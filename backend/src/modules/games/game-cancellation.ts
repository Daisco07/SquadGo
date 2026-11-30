import { fail } from '../../common/errors.js';
import type { PrismaService } from '../../database/prisma.service.js';

export type GameCancellationReason =
  | 'min_not_reached'
  | 'organizer'
  | 'landlord'
  | 'admin';

/**
 * Atomically closes a game to new bookings.
 *
 * The transaction does not execute payment operations.
 * All writers changing the game lifecycle must coordinate
 * through the same PostgreSQL game row.
 */
export async function beginGameCancellation(
  prisma: PrismaService,
  gameId: number,
  reason: GameCancellationReason,
  byUserId: number | null,
) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ game_id: number }>>`
      SELECT "game_id"
      FROM "Game"
      WHERE "game_id" = ${gameId}
      FOR UPDATE
    `;

    if (locked.length !== 1) {
      return { changed: false, previousStatus: null };
    }

    const game = await tx.game.findUnique({
      where: { id: gameId },
      select: {
        id: true,
        status: true,
        venueSlotId: true,
      },
    });

    if (!game ||
        game.status === 'CANCELLED' ||
        game.status === 'COMPLETED') {
      return { changed: false, previousStatus: null };
    }

    // Organizer cancellation must be authorized at commit time,
    // not only by an earlier API-level status check.
    if (reason === 'organizer' && game.status !== 'OPEN') {
      fail(
        409,
        'GAME_NOT_OPEN',
        'После набора состава организатор не может отменить игру',
      );
    }

    const updated = await tx.game.updateMany({
      where: {
        id: gameId,
        status: game.status,
      },
      data: {
        status: 'CANCELLED',
        cancelReason: reason,
        cancelledById: byUserId,
      },
    });

    if (updated.count !== 1) {
      throw new Error('Game cancellation state changed unexpectedly');
    }

    // Keep the venue slot BLOCKED until payment reconciliation
    // has finished. A separate finalizer will release or withdraw it.

    return {
      changed: true,
      previousStatus: game.status,
    };
  }, {
    maxWait: 5000,
    timeout: 10000,
  });
}