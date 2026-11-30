import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  reserveGameSeat,
  completePendingBooking,
  releasePendingBooking,
} from '../src/modules/bookings/booking-reservation.js';
import type { PrismaService } from '../src/database/prisma.service.js';

const future = () => new Date(Date.now() + 3_600_000);

function setup(bookings: Array<Record<string, unknown>> = []) {
  const calls: string[] = [];

  const game = {
    id: 10,
    status: 'OPEN',
    seatsTotal: 2,
    pricePerSeat: 3500,
    venueSlot: { startTime: future() },
    bookings,
  };

  const tx = {
    $queryRaw: async () => {
      calls.push('lock');
      return [{ game_id: 10 }];
    },
    game: {
      findUnique: async () => {
        calls.push('read');
        return game;
      },
    },
    booking: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push('create');
        assert.equal(data.status, 'PENDING');
        return { id: 50, ...data };
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push('update');
        assert.equal(data.status, 'PENDING');
        return { id: 50, ...data };
      },
    },
  };

  const prisma = {
    $transaction: async (
      callback: (client: typeof tx) => Promise<unknown>,
    ) => callback(tx),
  } as unknown as PrismaService;

  return { prisma, calls };
}

describe('Atomic booking reservation', () => {
  it('locks Game before reading capacity', async () => {
    const { prisma, calls } = setup();

    const result = await reserveGameSeat(
      prisma, 10, 100, 5,
    );

    assert.equal(result.bookingId, 50);
    assert.equal(result.amount, 3500);
    assert.deepEqual(calls, ['lock', 'read', 'create']);
  });

  it('counts PENDING as an occupied seat', async () => {
    const { prisma, calls } = setup([
      { playerId: 101, status: 'PENDING' },
      { playerId: 102, status: 'HELD' },
    ]);

    await assert.rejects(
      () => reserveGameSeat(prisma, 10, 103, 5),
      (error: unknown) =>
        error instanceof Error &&
        error.message.includes('Места закончились'),
    );

    assert.deepEqual(calls, ['lock', 'read']);
  });

  it('rejects duplicate PENDING reservations', async () => {
    const { prisma, calls } = setup([
      { playerId: 100, status: 'PENDING' },
    ]);

    await assert.rejects(
      () => reserveGameSeat(prisma, 10, 100, 5),
      (error: unknown) =>
        error instanceof Error &&
        error.message.includes('Вы уже заняли место'),
    );

    assert.deepEqual(calls, ['lock', 'read']);
  });

  it('reuses a cancelled booking', async () => {
    const { prisma, calls } = setup([
      {
        id: 50,
        playerId: 100,
        status: 'CANCELLED',
        cancelReason: 'player',
      },
    ]);

    const result = await reserveGameSeat(
      prisma, 10, 100, 5,
    );

    assert.equal(result.bookingId, 50);
    assert.deepEqual(calls, ['lock', 'read', 'update']);
  });
});

describe('Pending booking settlement', () => {
  function setupSettlement(
    gameStatus: 'OPEN' | 'CANCELLED' = 'OPEN',
    updatedCount = 1,
    heldCount = 2,
  ) {
    const calls: string[] = [];

    const tx = {
      $queryRaw: async () => {
        calls.push('lock');
        return [{ game_id: 10 }];
      },
      game: {
        findUnique: async () => {
          calls.push('read');
          return { status: gameStatus, seatsTotal: 2 };
        },
      },
      booking: {
        updateMany: async ({
          where,
          data,
        }: {
          where: { id: number; gameId: number; status: string };
          data: { status: string; holdRef?: string | null };
        }) => {
          calls.push(`update:${data.status}`);
          assert.equal(where.id, 50);
          assert.equal(where.gameId, 10);
          assert.equal(where.status, 'PENDING');
          return { count: updatedCount };
        },
        count: async ({ where }: { where: { status: string } }) => {
          assert.equal(where.status, 'HELD');
          calls.push('count');
          return heldCount;
        },
      },
    };

    const prisma = {
      $transaction: async (
        callback: (client: typeof tx) => Promise<unknown>,
      ) => callback(tx),
    } as unknown as PrismaService;

    return { prisma, calls };
  }

  it('confirms PENDING and calculates occupancy under lock', async () => {
    const { prisma, calls } = setupSettlement();

    const result = await completePendingBooking(
      prisma, 10, 50, 'hold-123',
    );

    assert.deepEqual(result, { accepted: true, filled: true });
    assert.deepEqual(calls, [
      'lock',
      'read',
      'update:HELD',
      'count',
    ]);
  });

  it('does not trigger Capture while another booking is PENDING', async () => {
    const { prisma, calls } = setupSettlement('OPEN', 1, 1);

    const result = await completePendingBooking(
      prisma, 10, 50, 'hold-123',
    );

    assert.deepEqual(result, {
      accepted: true,
      filled: false,
    });

    assert.deepEqual(calls, [
      'lock',
      'read',
      'update:HELD',
      'count',
    ]);
  });
  it('rejects confirmation after game cancellation', async () => {
    const { prisma, calls } = setupSettlement('CANCELLED');

    const result = await completePendingBooking(
      prisma, 10, 50, 'hold-123',
    );

    assert.deepEqual(result, { accepted: false, filled: false });
    assert.deepEqual(calls, ['lock', 'read']);
  });

  it('rejects confirmation of a non-PENDING booking', async () => {
    const { prisma, calls } = setupSettlement('OPEN', 0);

    const result = await completePendingBooking(
      prisma, 10, 50, 'hold-123',
    );

    assert.deepEqual(result, { accepted: false, filled: false });
    assert.deepEqual(calls, ['lock', 'read', 'update:HELD']);
  });

  it('releases only a PENDING booking under lock', async () => {
    const { prisma, calls } = setupSettlement();

    const released = await releasePendingBooking(
      prisma, 10, 50,
    );

    assert.equal(released, true);
    assert.deepEqual(calls, ['lock', 'update:CANCELLED']);
  });
});
