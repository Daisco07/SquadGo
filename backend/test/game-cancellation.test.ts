import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  beginGameCancellation,
} from '../src/modules/games/game-cancellation.js';
import type { PrismaService } from '../src/database/prisma.service.js';

type Status = 'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED';

function setup(status: Status, exists = true) {
  const calls: string[] = [];

  const tx = {
    $queryRaw: async () => {
      calls.push('lock');

      return exists ? [{ game_id: 10 }] : [];
    },
    game: {
      findUnique: async () => {
        calls.push('read');

        return exists
          ? { id: 10, status, venueSlotId: 5 }
          : null;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: number; status: string };
        data: {
          status: string;
          cancelReason: string;
          cancelledById: number | null;
        };
      }) => {
        calls.push('cancel');

        assert.equal(where.id, 10);
        assert.equal(where.status, status);
        assert.equal(data.status, 'CANCELLED');

        return { count: 1 };
      },
    },
    venueSlot: {
      update: async () => {
        throw new Error(
          'Venue slot must remain blocked until payment reconciliation',
        );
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

describe('Atomic game cancellation', () => {
  it('locks the game before changing status', async () => {
    const { prisma, calls } = setup('OPEN');

    const result = await beginGameCancellation(
      prisma, 10, 'organizer', 42,
    );

    assert.deepEqual(result, {
      changed: true,
      previousStatus: 'OPEN',
    });

    assert.deepEqual(calls, [
      'lock',
      'read',
      'cancel',
    ]);
  });

  it('allows administrator cancellation of FULL game', async () => {
    const { prisma, calls } = setup('FULL');

    const result = await beginGameCancellation(
      prisma, 10, 'admin', 99,
    );

    assert.equal(result.changed, true);
    assert.equal(result.previousStatus, 'FULL');
    assert.ok(calls.includes('cancel'));
  });

  it('rejects organizer cancellation after FULL', async () => {
    const { prisma, calls } = setup('FULL');

    await assert.rejects(
      () => beginGameCancellation(
        prisma, 10, 'organizer', 42,
      ),
      /После набора состава/,
    );

    assert.deepEqual(calls, ['lock', 'read']);
  });

  it('does not cancel an already cancelled game twice', async () => {
    const { prisma, calls } = setup('CANCELLED');

    const result = await beginGameCancellation(
      prisma, 10, 'admin', 99,
    );

    assert.deepEqual(result, {
      changed: false,
      previousStatus: null,
    });

    assert.deepEqual(calls, ['lock', 'read']);
  });
  it('does not cancel a completed game', async () => {
    const { prisma, calls } = setup('COMPLETED');

    const result = await beginGameCancellation(
      prisma, 10, 'admin', 99,
    );

    assert.equal(result.changed, false);
    assert.deepEqual(calls, ['lock', 'read']);
  });

  it('defers slot withdrawal on landlord cancellation', async () => {
    const { prisma, calls } = setup('OPEN');

    const result = await beginGameCancellation(
      prisma, 10, 'landlord', 7,
    );

    assert.equal(result.changed, true);
    assert.deepEqual(calls, ['lock', 'read', 'cancel']);
  });

  it('does not modify an unknown game', async () => {
    const { prisma, calls } = setup('OPEN', false);

    const result = await beginGameCancellation(
      prisma, 10, 'admin', 99,
    );

    assert.equal(result.changed, false);
    assert.deepEqual(calls, ['lock']);
  });
});