import { Inject, Injectable } from '@nestjs/common';
import type { PaymentOperationType } from '../../generated/prisma/client.js';
import { dec, money } from '../../common/money.js';
import { PrismaService } from '../../database/prisma.service.js';
import { PAYMENT_GATEWAY, type GatewayResult, type PaymentGateway } from './payment-gateway.js';

type Owner = { bookingId: number } | { payoutId: number };

/**
 * Все деньги — только через шлюз, каждая операция записывается в журнал PaymentOperation (NFR-10).
 * Ключ идемпотентности «объект + операция + попытка» уникален: повтор команды не даёт двойного списания (NFR-09, S-04).
 */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) readonly gateway: PaymentGateway,
  ) {}

  private async record(
    type: PaymentOperationType,
    owner: Owner,
    amount: number,
    key: string,
    call: () => Promise<GatewayResult>,
  ): Promise<GatewayResult> {
    // Compatibility with operations recorded before this migration.
    const previous = await this.prisma.paymentOperation.findUnique({
      where: { idempotencyKey: key },
    });
    if (previous) {
      return previous.gatewayResponse
        ? (JSON.parse(previous.gatewayResponse) as GatewayResult)
        : { ok: previous.status === 'SUCCESS' };
    }

    // Persist a unique durable intent before contacting the payment gateway.
    // A concurrent request with this key cannot send another gateway call.
    try {
      await this.prisma.paymentCommand.create({
        data: {
          ...owner,
          type,
          amount: dec(amount),
          status: 'PENDING',
          idempotencyKey: key,
        },
      });
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? error.code
          : null;
      if (code !== 'P2002') throw error;

      const existing = await this.prisma.paymentCommand.findUnique({
        where: { idempotencyKey: key },
      });
      if (
        existing?.gatewayResponse &&
        (existing.status === 'SUCCESS' || existing.status === 'ERROR')
      ) {
        return JSON.parse(existing.gatewayResponse) as GatewayResult;
      }
      throw new Error(`PAYMENT_COMMAND_UNRESOLVED: ${key}`);
    }

    let result: GatewayResult;
    try {
      result = await call();
    } catch (error) {
      // A gateway timeout does not prove that payment failed.
      // Leave an explicit unresolved command for reconciliation.
      await this.prisma.paymentCommand.updateMany({
        where: {
          idempotencyKey: key,
          status: { in: ['PENDING', 'UNKNOWN'] },
        },
        data: { status: 'UNKNOWN' },
      }).catch(() => undefined);
      throw error;
    }

    try {
      // Journal and command outcome are committed together. If commit fails,
      // the prior PENDING intent remains, preventing unsafe blind retries.
      await this.prisma.$transaction(async (tx) => {
        await tx.paymentOperation.create({
          data: {
            ...owner,
            type,
            amount: dec(amount),
            status: result.ok ? 'SUCCESS' : 'ERROR',
            gatewayResponse: JSON.stringify(result),
            idempotencyKey: key,
          },
        });
        await tx.paymentCommand.update({
          where: { idempotencyKey: key },
          data: {
            status: result.ok ? 'SUCCESS' : 'ERROR',
            gatewayResponse: JSON.stringify(result),
          },
        });
      });
    } catch (error) {
      await this.prisma.paymentCommand.updateMany({
        where: {
          idempotencyKey: key,
          status: { in: ['PENDING', 'UNKNOWN'] },
        },
        data: { status: 'UNKNOWN' },
      }).catch(() => undefined);
      throw error;
    }

    return result;
  }

  async reconcileCommand(
    key: string,
  ): Promise<
    'not_found' | 'unresolved' | 'already_recorded' | 'reconciled'
  > {
    const command = await this.prisma.paymentCommand.findUnique({
      where: { idempotencyKey: key },
    });

    if (!command) return 'not_found';

    const previous = await this.prisma.paymentOperation.findUnique({
      where: { idempotencyKey: key },
    });

    const consistent =
      previous !== null &&
      previous.type === command.type &&
      previous.bookingId === command.bookingId &&
      previous.payoutId === command.payoutId &&
      previous.status === command.status &&
      previous.gatewayResponse !== null &&
      previous.gatewayResponse === command.gatewayResponse;

    if (
      consistent &&
      (command.status === 'SUCCESS' || command.status === 'ERROR')
    ) {
      return 'already_recorded';
    }

    // Missing gateway evidence is not proof of payment failure.
    const result = await this.gateway.resultByIdempotencyKey(key);

    if (!result) return 'unresolved';

    const status = result.ok ? 'SUCCESS' : 'ERROR';
    const response = JSON.stringify(result);

    await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{ idempotency_key: string }>
      >`
        SELECT "idempotency_key"
        FROM "PaymentCommand"
        WHERE "idempotency_key" = ${key}
        FOR UPDATE
      `;

      if (locked.length !== 1) {
        throw new Error('Payment command disappeared');
      }

      const current = await tx.paymentCommand.findUnique({
        where: { idempotencyKey: key },
      });

      if (!current) {
        throw new Error('Payment command missing after lock');
      }

      if (
        (current.status === 'SUCCESS' && status !== 'SUCCESS') ||
        (current.status === 'ERROR' && status !== 'ERROR')
      ) {
        throw new Error('Conflicting payment command outcome');
      }

      const operation = await tx.paymentOperation.findUnique({
        where: { idempotencyKey: key },
      });

      if (operation) {
        if (
          operation.type !== current.type ||
          operation.bookingId !== current.bookingId ||
          operation.payoutId !== current.payoutId ||
          operation.status !== status ||
          operation.gatewayResponse !== response
        ) {
          throw new Error('Conflicting payment operation journal');
        }
      } else {
        await tx.paymentOperation.create({
          data: {
            bookingId: current.bookingId,
            payoutId: current.payoutId,
            type: current.type,
            amount: current.amount,
            status,
            gatewayResponse: response,
            idempotencyKey: key,
          },
        });
      }

      await tx.paymentCommand.update({
        where: { idempotencyKey: key },
        data: {
          status,
          gatewayResponse: response,
        },
      });
    });

    return 'reconciled';
  }
  hold(bookingId: number, cardToken: string, amount: number, attempt: number) {
    const key = `booking:${bookingId}:hold:${attempt}`;
    return this.record('HOLD', { bookingId }, amount, key, () => this.gateway.hold(cardToken, amount, key));
  }

  capture(bookingId: number, holdRef: string, amount: number, attempt = 1) {
    const key = `booking:${bookingId}:capture:${holdRef}:${attempt}`;
    return this.record('CAPTURE', { bookingId }, amount, key, () => this.gateway.capture(holdRef, key));
  }

  void(bookingId: number, holdRef: string, amount: number) {
    const key = `booking:${bookingId}:void:${holdRef}`;
    return this.record('VOID', { bookingId }, amount, key, () => this.gateway.void(holdRef, key));
  }

  refund(bookingId: number, holdRef: string, amount: number) {
    const key = `booking:${bookingId}:refund:${holdRef}`;
    return this.record('REFUND', { bookingId }, amount, key, () => this.gateway.refund(holdRef, key));
  }

  payout(payoutId: number, payoutToken: string, amount: number, attempt = 1) {
    const key = `payout:${payoutId}:payout:${attempt}`;
    return this.record('PAYOUT', { payoutId }, amount, key, () => this.gateway.payout(payoutToken, amount, key));
  }

  /** Хронология операций по брони с ответами шлюза (критерий NFR-10). */
  async history(where: { bookingId?: number; payoutId?: number; gameId?: number }) {
    const rows = await this.prisma.paymentOperation.findMany({
      where: where.gameId ? { booking: { gameId: where.gameId } } : { bookingId: where.bookingId, payoutId: where.payoutId },
      orderBy: { id: 'asc' },
      take: 500,
    });
    return rows.map((r) => ({ ...r, amount: money(r.amount) }));
  }
}
