import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  planRecoveryEffect,
  type RecoveryAction,
} from './payment-recovery-policy.js';

export type RecoveryExecutionStatus =
  | 'disabled'
  | 'applied'
  | 'skipped'
  | 'manual_review'
  | 'wait';

export interface RecoveryExecutionResult {
  idempotencyKey: string;
  status: RecoveryExecutionStatus;
  action: RecoveryAction;
  reason: string;
}

function result(
  key: string,
  status: RecoveryExecutionStatus,
  action: RecoveryAction,
  reason: string,
): RecoveryExecutionResult {
  return { idempotencyKey: key, status, action, reason };
}

function manual(key: string, reason: string): RecoveryExecutionResult {
  return result(key, 'manual_review', 'manual_review', reason);
}

function gatewayEvidence(
  raw: string | null,
): { ok: boolean; ref: string | null } | null {
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !('ok' in parsed) ||
      typeof parsed.ok !== 'boolean'
    ) {
      return null;
    }

    const ref =
      'ref' in parsed &&
      typeof parsed.ref === 'string' &&
      parsed.ref.length > 0
        ? parsed.ref
        : null;

    return { ok: parsed.ok, ref };
  } catch {
    return null;
  }
}

/**
 * Stage 68B2B: strictly opt-in business-state recovery.
 *
 * Not connected to an API, worker, timer or recovery scanner.
 * Does not contact the payment gateway.
 *
 * Supported writes:
 * - successful HOLD: PENDING -> HELD
 * - successful PAYOUT: PENDING -> PAID
 * - failed PAYOUT: PENDING -> ERROR
 *
 * Other transitions require further lifecycle verification.
 */
@Injectable()
export class PaymentRecoveryExecutorService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(key: string): Promise<RecoveryExecutionResult> {
    if (process.env.PAYMENT_RECOVERY_APPLY !== 'enabled') {
      return result(
        key,
        'disabled',
        'no_action',
        'Recovery writes are disabled',
      );
    }

    if (!key || key.length > 100) {
      return manual(key, 'Invalid idempotency key');
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Discovery is not authoritative. Re-read after locks.
        const candidate = await tx.paymentCommand.findUnique({
          where: { idempotencyKey: key },
          select: {
            type: true,
            bookingId: true,
            payoutId: true,
          },
        });

        if (!candidate) {
          return manual(key, 'Payment command missing');
        }

        if (candidate.type !== 'HOLD' && candidate.type !== 'PAYOUT') {
          return manual(key, 'Operation not enabled for execution');
        }

        const hasBooking = candidate.bookingId !== null;
        const hasPayout = candidate.payoutId !== null;

        if (hasBooking === hasPayout) {
          return manual(key, 'Invalid payment ownership');
        }

        let gameId: number;

        if (candidate.bookingId !== null) {
          const owner = await tx.booking.findUnique({
            where: { id: candidate.bookingId },
            select: { gameId: true },
          });

          if (!owner) {
            return manual(key, 'Booking missing');
          }

          gameId = owner.gameId;
        } else {
          const owner = await tx.payout.findUnique({
            where: { id: candidate.payoutId! },
            select: { gameId: true },
          });

          if (!owner) {
            return manual(key, 'Payout missing');
          }

          gameId = owner.gameId;
        }

        // Lock order shared with game cancellation:
        // Game -> Booking/Payout -> PaymentCommand.
        const gameLock = await tx.$queryRaw<
          Array<{ game_id: number }>
        >`
          SELECT "game_id"
          FROM "Game"
          WHERE "game_id" = ${gameId}
          FOR UPDATE
        `;

        if (gameLock.length !== 1) {
          return manual(key, 'Game lock unavailable');
        }

        if (candidate.bookingId !== null) {
          const ownerLock = await tx.$queryRaw<
            Array<{ booking_id: number }>
          >`
            SELECT "booking_id"
            FROM "Booking"
            WHERE "booking_id" = ${candidate.bookingId}
            FOR UPDATE
          `;

          if (ownerLock.length !== 1) {
            return manual(key, 'Booking lock unavailable');
          }
        } else {
          const ownerLock = await tx.$queryRaw<
            Array<{ payout_id: number }>
          >`
            SELECT "payout_id"
            FROM "Payout"
            WHERE "payout_id" = ${candidate.payoutId}
            FOR UPDATE
          `;

          if (ownerLock.length !== 1) {
            return manual(key, 'Payout lock unavailable');
          }
        }

        const commandLock = await tx.$queryRaw<
          Array<{ idempotency_key: string }>
        >`
          SELECT "idempotency_key"
          FROM "PaymentCommand"
          WHERE "idempotency_key" = ${key}
          FOR UPDATE
        `;

        if (commandLock.length !== 1) {
          return manual(key, 'Payment command lock unavailable');
        }

        // All important state is read again after acquiring locks.
        const game = await tx.game.findUnique({
          where: { id: gameId },
          select: {
            status: true,
            cancelReason: true,
          },
        });

        const command = await tx.paymentCommand.findUnique({
          where: { idempotencyKey: key },
          include: {
            booking: {
              select: {
                gameId: true,
                status: true,
                holdRef: true,
                cancelReason: true,
                amount: true,
              },
            },
            payout: {
              select: {
                gameId: true,
                status: true,
                paidAt: true,
                payoutAmount: true,
              },
            },
          },
        });

        if (!game || !command) {
          return manual(key, 'State disappeared after locking');
        }

        if (
          command.type !== candidate.type ||
          command.bookingId !== candidate.bookingId ||
          command.payoutId !== candidate.payoutId
        ) {
          return manual(key, 'Payment ownership changed');
        }

        if (
          hasBooking
            ? !command.booking ||
              command.payout !== null ||
              command.booking.gameId !== gameId
            : !command.payout ||
              command.booking !== null ||
              command.payout.gameId !== gameId
        ) {
          return manual(key, 'Locked owner mismatch');
        }

        if (
          command.status === 'PENDING' ||
          command.status === 'UNKNOWN'
        ) {
          return result(
            key,
            'wait',
            'wait',
            'Gateway outcome is not terminal',
          );
        }

        // First execution version supports a single payment
        // attempt per owner. Multiple attempts require a separate,
        // history-aware settlement algorithm.
        const ownerWhere =
          candidate.bookingId !== null
            ? { bookingId: candidate.bookingId }
            : { payoutId: candidate.payoutId! };

        const commands = await tx.paymentCommand.findMany({
          where: ownerWhere,
          select: { idempotencyKey: true },
          take: 2,
        });

        if (
          commands.length !== 1 ||
          commands[0]?.idempotencyKey !== key
        ) {
          return manual(key, 'Multiple payment commands require review');
        }

        const operations = await tx.paymentOperation.findMany({
          where: ownerWhere,
          take: 2,
        });

        const journal = operations[0];

        if (
          operations.length !== 1 ||
          !journal ||
          journal.idempotencyKey !== key ||
          journal.type !== command.type ||
          journal.bookingId !== command.bookingId ||
          journal.payoutId !== command.payoutId ||
          journal.status !== command.status ||
          !journal.amount.equals(command.amount) ||
          journal.gatewayResponse === null ||
          journal.gatewayResponse !== command.gatewayResponse
        ) {
          return manual(key, 'Payment history or journal mismatch');
        }

        const evidence = gatewayEvidence(command.gatewayResponse);

        if (
          !evidence ||
          evidence.ok !== (command.status === 'SUCCESS')
        ) {
          return manual(key, 'Gateway evidence mismatch');
        }

        if (command.type === 'HOLD') {
          if (
            !command.booking ||
            !command.booking.amount.equals(command.amount)
          ) {
            return manual(key, 'Booking amount mismatch');
          }
        }

        if (command.type === 'PAYOUT') {
          if (
            !command.payout ||
            !command.payout.payoutAmount.equals(command.amount)
          ) {
            return manual(key, 'Payout amount mismatch');
          }
        }

        const decision = planRecoveryEffect({
          operation: command.type,
          outcome: command.status,
          journalVerified: true,
          historyVerified: true,
          gatewayRef: evidence.ref,
          booking: command.booking
            ? {
                status: command.booking.status,
                gameStatus: game.status,
                holdRef: command.booking.holdRef,
              }
            : undefined,
          payout: command.payout
            ? { status: command.payout.status }
            : undefined,
        });

        if (decision.action === 'wait') {
          return result(key, 'wait', 'wait', decision.reason);
        }

        if (decision.action === 'no_action') {
          return result(key, 'skipped', 'no_action', decision.reason);
        }

        if (!decision.requiresLockedRevalidation) {
          return manual(key, decision.reason);
        }

        if (decision.action === 'confirm_hold') {
          if (
            !command.booking ||
            command.bookingId === null ||
            command.booking.status !== 'PENDING' ||
            command.booking.holdRef !== null ||
            command.booking.cancelReason !== null ||
            game.status !== 'OPEN' ||
            game.cancelReason !== null ||
            !evidence.ref
          ) {
            return manual(key, 'Unsafe Hold settlement state');
          }

          const updated = await tx.booking.updateMany({
            where: {
              id: command.bookingId,
              gameId,
              status: 'PENDING',
              holdRef: null,
              cancelReason: null,
            },
            data: {
              status: 'HELD',
              holdRef: evidence.ref,
            },
          });

          if (updated.count !== 1) {
            throw new Error('Recovery booking compare-and-swap failed');
          }

          return result(
            key,
            'applied',
            'confirm_hold',
            'Confirmed Hold recovered',
          );
        }

        if (
          decision.action === 'mark_payout_paid' ||
          decision.action === 'mark_payout_error'
        ) {
          if (
            !command.payout ||
            command.payoutId === null ||
            command.payout.status !== 'PENDING' ||
            command.payout.paidAt !== null ||
            game.status !== 'COMPLETED' ||
            game.cancelReason !== null
          ) {
            return manual(key, 'Unsafe payout settlement state');
          }

          const paid = decision.action === 'mark_payout_paid';

          if (paid && !evidence.ref) {
            return manual(key, 'Successful payout has no reference');
          }

          const updated = await tx.payout.updateMany({
            where: {
              id: command.payoutId,
              gameId,
              status: 'PENDING',
              paidAt: null,
            },
            data: paid
              ? { status: 'PAID', paidAt: new Date() }
              : { status: 'ERROR' },
          });

          if (updated.count !== 1) {
            throw new Error('Recovery payout compare-and-swap failed');
          }

          return result(
            key,
            'applied',
            decision.action,
            decision.reason,
          );
        }

        // In particular, do not automatically release a failed
        // Hold without verifying organizer, seat and lifecycle effects.
        return manual(
          key,
          'Recovery transition requires lifecycle integration',
        );
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 10000,
      },
    );
  }
}
