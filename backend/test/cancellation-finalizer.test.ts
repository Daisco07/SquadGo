import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  finalizeCancelledGame,
} from '../src/modules/games/cancellation-finalizer.js';
import type { PrismaService } from '../src/database/prisma.service.js';

type Operation = {
  bookingId: number;
  type: 'HOLD' | 'CAPTURE' | 'VOID' | 'REFUND';
  status: 'SUCCESS';
  idempotencyKey: string;
  gatewayResponse: string | null;
};

type Command = {
  bookingId: number;
  type: Operation['type'];
  status: 'PENDING' | 'UNKNOWN' | 'SUCCESS' | 'ERROR';
  idempotencyKey: string;
  gatewayResponse: string | null;
};

function setup(options: {
  gameStatus?: string;
  cancelReason?: string;
  active?: number;
  operations?: Operation[];
  commands?: Command[];
} = {}) {
  const calls: string[] = [];

  const tx = {
    $queryRaw: async () => {
      calls.push('lock');
      return [{ game_id: 10 }];
    },
    game: {
      findUnique: async () => ({
        status: options.gameStatus ?? 'CANCELLED',
        cancelReason: options.cancelReason ?? 'organizer',
        venueSlotId: 5,
      }),
    },
    booking: {
      count: async () => options.active ?? 0,
    },
    paymentCommand: { findMany: async () => options.commands ?? [] },
    paymentOperation: {
      findMany: async () => options.operations ?? [],
    },
    venueSlot: {
      updateMany: async ({ where, data }: any) => {
        calls.push(`slot:${data.status}`);

        assert.equal(where.id, 5);
        assert.equal(where.status, 'BLOCKED');

        return { count: 1 };
      },
    },
  };

  const prisma = {
    $transaction: async (fn: any) => fn(tx),
  } as unknown as PrismaService;

  return { prisma, calls };
}

function paymentOperations(
  captured: boolean,
  reversal: 'VOID' | 'REFUND' | null,
): Operation[] {
  const prefix = 'booking:50';
  const ref = 'hold-ref-50';

  const result: Operation[] = [{
    bookingId: 50,
    type: 'HOLD',
    status: 'SUCCESS',
    idempotencyKey: `${prefix}:hold:1`,
    gatewayResponse: JSON.stringify({ ok: true, ref }),
  }];

  if (captured) {
    result.push({
      bookingId: 50,
      type: 'CAPTURE',
      status: 'SUCCESS',
      idempotencyKey: `${prefix}:capture:${ref}:1`,
      gatewayResponse: '{"ok":true}',
    });
  }

  if (reversal) {
    result.push({
      bookingId: 50,
      type: reversal,
      status: 'SUCCESS',
      idempotencyKey: `${prefix}:${reversal.toLowerCase()}:${ref}`,
      gatewayResponse: '{"ok":true}',
    });
  }

  return result;
}

describe('Cancelled game finalization', () => {
  it('does not release an active game', async () => {
    const f = setup({ gameStatus: 'OPEN' });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'skipped',
    );

    assert.deepEqual(f.calls, ['lock']);
  });

  it('keeps the slot locked while bookings are active', async () => {
    const f = setup({ active: 1 });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'pending',
    );

    assert.deepEqual(f.calls, ['lock']);
  });

  it('waits for reversal of a successful Hold', async () => {
    const f = setup({
      operations: paymentOperations(false, null),
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'pending',
    );
  });

  it('releases the slot after a successful Void', async () => {
    const f = setup({
      operations: paymentOperations(false, 'VOID'),
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'finalized',
    );

    assert.ok(f.calls.includes('slot:PUBLISHED'));
  });

  it('requires Refund after Capture, not just Void', async () => {
    const f = setup({
      operations: paymentOperations(true, 'VOID'),
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'pending',
    );

    assert.deepEqual(f.calls, ['lock']);
  });

  it('releases the slot after a successful Refund', async () => {
    const f = setup({
      operations: paymentOperations(true, 'REFUND'),
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'finalized',
    );
  });

  it('keeps slot blocked for a PENDING command', async () => {
    const f = setup({
      commands: [{
        bookingId: 50,
        type: 'HOLD',
        status: 'PENDING',
        idempotencyKey: 'booking:50:hold:1',
        gatewayResponse: null,
      }],
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'pending',
    );

    assert.ok(!f.calls.some((call) => call.startsWith('slot:')));
  });

  it('keeps slot blocked for an UNKNOWN command', async () => {
    const f = setup({
      commands: [{
        bookingId: 50,
        type: 'VOID',
        status: 'UNKNOWN',
        idempotencyKey: 'booking:50:void:hold-ref-50',
        gatewayResponse: null,
      }],
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'pending',
    );
  });

  it('requires a journal entry for terminal commands', async () => {
    const f = setup({
      commands: [{
        bookingId: 50,
        type: 'HOLD',
        status: 'SUCCESS',
        idempotencyKey: 'booking:50:hold:1',
        gatewayResponse: JSON.stringify({
          ok: true,
          ref: 'hold-ref-50',
        }),
      }],
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'pending',
    );
  });

  it('finalizes when commands and journal agree', async () => {
    const operations = paymentOperations(false, 'VOID');

    const commands: Command[] = operations.map(
      (operation) => ({
        bookingId: operation.bookingId,
        type: operation.type,
        status: operation.status,
        idempotencyKey: operation.idempotencyKey,
        gatewayResponse: operation.gatewayResponse,
      }),
    );

    const f = setup({ operations, commands });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'finalized',
    );

    assert.ok(f.calls.includes('slot:PUBLISHED'));
  });

  it('withdraws landlord-cancelled slots', async () => {
    const f = setup({
      cancelReason: 'landlord',
    });

    assert.equal(
      await finalizeCancelledGame(f.prisma, 10),
      'finalized',
    );

    assert.ok(f.calls.includes('slot:WITHDRAWN'));
  });
});