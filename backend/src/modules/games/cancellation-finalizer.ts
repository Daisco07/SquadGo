import type { PrismaService } from '../../database/prisma.service.js';

export type CancellationFinalization =
  | 'skipped'
  | 'pending'
  | 'finalized';

/**
 * Releases a cancelled game's venue slot only after verifying
 * completed booking statuses and recorded payment compensations.
 *
 * The check and slot update share one PostgreSQL transaction.
 * This is not a substitute for reconciliation of unknown gateway calls.
 */
export async function finalizeCancelledGame(
  prisma: PrismaService,
  gameId: number,
): Promise<CancellationFinalization> {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ game_id: number }>>`
      SELECT "game_id"
      FROM "Game"
      WHERE "game_id" = ${gameId}
      FOR UPDATE
    `;

    if (locked.length !== 1) return 'skipped';

    const game = await tx.game.findUnique({
      where: { id: gameId },
      select: {
        status: true,
        cancelReason: true,
        venueSlotId: true,
      },
    });

    if (!game || game.status !== 'CANCELLED') {
      return 'skipped';
    }

    const active = await tx.booking.count({
      where: {
        gameId,
        status: {
          in: ['PENDING', 'HELD', 'PAID'],
        },
      },
    });

    if (active !== 0) return 'pending';

    // Check durable payment commands before releasing the venue.
    const commands = await tx.paymentCommand.findMany({
      where: { booking: { gameId } },
      select: {
        bookingId: true,
        type: true,
        status: true,
        idempotencyKey: true,
        gatewayResponse: true,
      },
    });

    if (commands.some(
      (cmd) => cmd.status === 'PENDING' || cmd.status === 'UNKNOWN',
    )) {
      return 'pending';
    }

    const operations = await tx.paymentOperation.findMany({
      where: {
        booking: { gameId },
      },
      select: {
        bookingId: true,
        type: true,
        status: true,
        idempotencyKey: true,
        gatewayResponse: true,
      },
    });

    // Terminal commands must match a durable payment journal entry.
    for (const cmd of commands) {
      if (
        (cmd.status !== 'SUCCESS' && cmd.status !== 'ERROR') ||
        !cmd.gatewayResponse ||
        !operations.some((op) =>
          op.idempotencyKey === cmd.idempotencyKey &&
          op.bookingId === cmd.bookingId &&
          op.type === cmd.type &&
          op.status === cmd.status &&
          !!op.gatewayResponse,
        )
      ) {
        return 'pending';
      }
    }

    const successful = operations.filter(
      (op) => op.status === 'SUCCESS',
    );

    for (const hold of successful.filter(
      (op) => op.type === 'HOLD',
    )) {
      if (hold.bookingId == null || !hold.gatewayResponse) {
        return 'pending';
      }

      let ref: string;

      try {
        const response: unknown = JSON.parse(hold.gatewayResponse);

        if (
          !response ||
          typeof response !== 'object' ||
          !('ref' in response) ||
          typeof response.ref !== 'string' ||
          !response.ref
        ) {
          return 'pending';
        }

        ref = response.ref;
      } catch {
        return 'pending';
      }

      const prefix = `booking:${hold.bookingId}`;

      const captured = successful.some(
        (op) =>
          op.type === 'CAPTURE' &&
          op.bookingId === hold.bookingId &&
          op.idempotencyKey.startsWith(
            `${prefix}:capture:${ref}:`,
          ),
      );

      const expectedKey = captured
        ? `${prefix}:refund:${ref}`
        : `${prefix}:void:${ref}`;

      const compensated = successful.some(
        (op) =>
          op.bookingId === hold.bookingId &&
          op.type === (captured ? 'REFUND' : 'VOID') &&
          op.idempotencyKey === expectedKey,
      );

      if (!compensated) return 'pending';
    }

    // Do not overwrite a slot that another process has changed.
    const released = await tx.venueSlot.updateMany({
      where: {
        id: game.venueSlotId,
        status: 'BLOCKED',
      },
      data: {
        status: game.cancelReason === 'landlord'
          ? 'WITHDRAWN'
          : 'PUBLISHED',
      },
    });

    return released.count === 1 ? 'finalized' : 'skipped';
  }, {
    maxWait: 5000,
    timeout: 10000,
  });
}