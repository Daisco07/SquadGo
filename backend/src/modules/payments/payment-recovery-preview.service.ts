import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  planRecoveryEffect,
  type RecoveryDecision,
} from './payment-recovery-policy.js';

export interface PaymentRecoveryPreview extends RecoveryDecision {
  idempotencyKey: string;
}

function manual(
  idempotencyKey: string,
  reason: string,
): PaymentRecoveryPreview {
  return {
    idempotencyKey,
    action: 'manual_review',
    reason,
    requiresLockedRevalidation: false,
  };
}

function readGatewayResult(
  raw: string | null,
): { ok: boolean; ref: string | null } | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(raw);

    if (
      value === null ||
      typeof value !== 'object' ||
      !('ok' in value) ||
      typeof value.ok !== 'boolean'
    ) {
      return null;
    }

    const ref =
      'ref' in value &&
      typeof value.ref === 'string' &&
      value.ref.length > 0
        ? value.ref
        : null;

    return { ok: value.ok, ref };
  } catch {
    return null;
  }
}

/**
 * Stage 68B2A: read-only recovery preview.
 *
 * Reads a consistent PostgreSQL snapshot and proposes an action.
 * Does not execute payments or modify business entities.
 *
 * Every proposed write requires a later transaction with row locks
 * and independent revalidation.
 */
@Injectable()
export class PaymentRecoveryPreviewService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(key: string): Promise<PaymentRecoveryPreview> {
    if (!key || key.length > 100) {
      return manual(key, 'Invalid idempotency key');
    }

    return this.prisma.$transaction(
      async (tx) => {
        const command = await tx.paymentCommand.findUnique({
          where: { idempotencyKey: key },
          include: {
            booking: {
              select: {
                status: true,
                holdRef: true,
                amount: true,
                game: {
                  select: { status: true },
                },
              },
            },
            payout: {
              select: {
                status: true,
                payoutAmount: true,
              },
            },
          },
        });

        if (!command) {
          return manual(key, 'Payment command not found');
        }

        if (
          command.status === 'PENDING' ||
          command.status === 'UNKNOWN'
        ) {
          return {
            idempotencyKey: key,
            ...planRecoveryEffect({
              operation: command.type,
              outcome: command.status,
              journalVerified: false,
              historyVerified: false,
            }),
          };
        }

        const hasBooking = command.bookingId !== null;
        const hasPayout = command.payoutId !== null;

        if (hasBooking === hasPayout) {
          return manual(key, 'Invalid payment ownership');
        }

        const operation = await tx.paymentOperation.findUnique({
          where: { idempotencyKey: key },
        });

        const journalVerified =
          operation !== null &&
          operation.type === command.type &&
          operation.bookingId === command.bookingId &&
          operation.payoutId === command.payoutId &&
          operation.status === command.status &&
          operation.amount.equals(command.amount) &&
          operation.gatewayResponse !== null &&
          operation.gatewayResponse === command.gatewayResponse;

        if (!journalVerified) {
          return manual(key, 'Payment journal mismatch');
        }

        const gateway = readGatewayResult(command.gatewayResponse);

        if (
          !gateway ||
          gateway.ok !== (command.status === 'SUCCESS')
        ) {
          return manual(key, 'Invalid gateway evidence');
        }

        // Conservative first phase:
        // Capture, Void and Refund require additional
        // game-wide history verification before settlement.
        if (command.type !== 'HOLD' && command.type !== 'PAYOUT') {
          return manual(
            key,
            'Operation requires extended settlement verification',
          );
        }

        if (command.type === 'HOLD') {
          if (
            !command.booking ||
            command.payout ||
            !command.booking.amount.equals(command.amount)
          ) {
            return manual(key, 'Booking amount or owner mismatch');
          }
        }

        if (command.type === 'PAYOUT') {
          if (
            !command.payout ||
            command.booking ||
            !command.payout.payoutAmount.equals(command.amount)
          ) {
            return manual(key, 'Payout amount or owner mismatch');
          }

          if (command.status === 'SUCCESS' && !gateway.ref) {
            return manual(key, 'Successful payout has no reference');
          }
        }

        const history = await tx.paymentOperation.findMany({
          where: hasBooking
            ? { bookingId: command.bookingId }
            : { payoutId: command.payoutId },
          select: {
            idempotencyKey: true,
            status: true,
          },
          take: 501,
        });

        // Never claim a complete history when the result is capped.
        if (history.length >= 501) {
          return manual(key, 'Payment history exceeds safety limit');
        }

        const ownEntries = history.filter(
          (entry) => entry.idempotencyKey === key,
        );

        if (ownEntries.length !== 1) {
          return manual(key, 'Payment history is incomplete');
        }

        const conflictingSuccess = history.some(
          (entry) =>
            entry.idempotencyKey !== key &&
            entry.status === 'SUCCESS',
        );

        if (conflictingSuccess) {
          return manual(key, 'Conflicting successful payment');
        }

        const decision = planRecoveryEffect({
          operation: command.type,
          outcome: command.status,
          journalVerified: true,
          historyVerified: true,
          gatewayRef: gateway.ref,
          booking: command.booking
            ? {
                status: command.booking.status,
                gameStatus: command.booking.game.status,
                holdRef: command.booking.holdRef,
              }
            : undefined,
          payout: command.payout
            ? { status: command.payout.status }
            : undefined,
        });

        return {
          idempotencyKey: key,
          ...decision,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        maxWait: 5000,
        timeout: 10000,
      },
    );
  }
}
