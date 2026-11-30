import { fail } from '../../common/errors.js';
import { money } from '../../common/money.js';
import { PrismaService } from '../../database/prisma.service.js';
import { gameInclude, RESERVED_BOOKING } from '../games/game.presenter.js';

/**
 * Atomically reserves one seat before an external payment operation.
 *
 * Every capacity-changing reservation must acquire the same Game row lock.
 * The lock is released by PostgreSQL when the transaction finishes.
 *
 * This function does not communicate with a payment gateway.
 */
export async function reserveGameSeat(
  prisma: PrismaService,
  gameId: number,
  playerId: number,
  cardId: number,
) {
  return prisma.$transaction(async (tx) => {
    // Serialize reservations for the same game.
    const locked = await tx.$queryRaw<Array<{ game_id: number }>>`
      SELECT "game_id"
      FROM "Game"
      WHERE "game_id" = ${gameId}
      FOR UPDATE
    `;

    if (locked.length !== 1) {
      fail(404, 'GAME_NOT_FOUND', 'Игра не найдена');
    }

    // Read capacity only after acquiring the database lock.
    const game = await tx.game.findUnique({
      where: { id: gameId },
      include: gameInclude,
    });

    if (!game) {
      fail(404, 'GAME_NOT_FOUND', 'Игра не найдена');
    }

    if (game.status !== 'OPEN') {
      fail(409, 'GAME_NOT_OPEN', 'Игра закрыта или отменена');
    }

    if (game.venueSlot.startTime.getTime() <= Date.now()) {
      fail(409, 'GAME_STARTED', 'Игра уже началась');
    }

    const existing = game.bookings.find(
      (booking) => booking.playerId === playerId,
    );

    if (
      existing &&
      (RESERVED_BOOKING as readonly string[]).includes(existing.status)
    ) {
      fail(409, 'ALREADY_BOOKED', 'Вы уже заняли место в этой игре');
    }

    if (existing?.cancelReason === 'excluded') {
      fail(403, 'EXCLUDED', 'Организатор исключил вас из этой игры');
    }

    const reserved = game.bookings.filter(
      (booking) =>
        (RESERVED_BOOKING as readonly string[]).includes(booking.status),
    ).length;

    if (reserved >= game.seatsTotal) {
      fail(409, 'NO_SEATS', 'Места закончились');
    }

    const booking = existing
      ? await tx.booking.update({
          where: { id: existing.id },
          data: {
            status: 'PENDING',
            cardId,
            amount: game.pricePerSeat,
            holdRef: null,
            cancelReason: null,
            attended: null,
          },
        })
      : await tx.booking.create({
          data: {
            gameId,
            playerId,
            cardId,
            amount: game.pricePerSeat,
            status: 'PENDING',
          },
        });

    return {
      bookingId: booking.id,
      gameId,
      amount: money(game.pricePerSeat),
    };
  }, {
    maxWait: 5000,
    timeout: 10000,
  });
}

/**
 * Confirms a successful payment Hold.
 *
 * The game row is locked before checking status and changing PENDING
 * to HELD. All capacity-changing writers must follow this rule.
 */
export async function completePendingBooking(
  prisma: PrismaService,
  gameId: number,
  bookingId: number,
  holdRef: string,
): Promise<{ accepted: boolean; filled: boolean }> {
  if (!holdRef) {
    throw new Error('Payment Hold reference is required');
  }

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ game_id: number }>>`
      SELECT "game_id"
      FROM "Game"
      WHERE "game_id" = ${gameId}
      FOR UPDATE
    `;

    if (locked.length !== 1) {
      return { accepted: false, filled: false };
    }

    const game = await tx.game.findUnique({
      where: { id: gameId },
      select: { status: true, seatsTotal: true },
    });

    if (!game || game.status !== 'OPEN') {
      return { accepted: false, filled: false };
    }

    const updated = await tx.booking.updateMany({
      where: {
        id: bookingId,
        gameId,
        status: 'PENDING',
      },
      data: {
        status: 'HELD',
        holdRef,
      },
    });

    if (updated.count !== 1) {
      return { accepted: false, filled: false };
    }

    const held = await tx.booking.count({
      where: {
        gameId,
        status: 'HELD',
      },
    });

    return {
      accepted: true,
      filled: held >= game.seatsTotal,
    };
  }, {
    maxWait: 5000,
    timeout: 10000,
  });
}

/**
 * Releases a PENDING reservation after a definitive payment failure
 * or after a successful reversal of a previously accepted Hold.
 *
 * Do not use this for a payment with unknown delivery/status.
 */
export async function releasePendingBooking(
  prisma: PrismaService,
  gameId: number,
  bookingId: number,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ game_id: number }>>`
      SELECT "game_id"
      FROM "Game"
      WHERE "game_id" = ${gameId}
      FOR UPDATE
    `;

    if (locked.length !== 1) {
      return false;
    }

    const updated = await tx.booking.updateMany({
      where: {
        id: bookingId,
        gameId,
        status: 'PENDING',
      },
      data: {
        status: 'CANCELLED',
        cancelReason: 'hold_invalid',
        holdRef: null,
      },
    });

    return updated.count === 1;
  }, {
    maxWait: 5000,
    timeout: 10000,
  });
}
