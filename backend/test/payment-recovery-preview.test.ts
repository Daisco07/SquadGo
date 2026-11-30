import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Prisma } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import {
  PaymentRecoveryPreviewService,
} from '../src/modules/payments/payment-recovery-preview.service.js';

function fixture() {
  const key = 'booking:12:hold:1';
  const reads: string[] = [];

  const amount = new Prisma.Decimal('3500.00');

  const state: {
    command: any;
    operation: any;
    history: any[];
  } = {
    command: {
      idempotencyKey: key,
      bookingId: 12,
      payoutId: null,
      type: 'HOLD',
      amount,
      status: 'SUCCESS',
      gatewayResponse: JSON.stringify({
        ok: true,
        ref: 'hold-12',
      }),
      booking: {
        status: 'PENDING',
        amount,
        holdRef: null,
        game: { status: 'OPEN' },
      },
      payout: null,
    },
    operation: null,
    history: [
      {
        idempotencyKey: key,
        status: 'SUCCESS',
      },
    ],
  };

  state.operation = {
    idempotencyKey: key,
    bookingId: 12,
    payoutId: null,
    type: 'HOLD',
    amount,
    status: 'SUCCESS',
    gatewayResponse: state.command.gatewayResponse,
  };

  const tx: any = {
    paymentCommand: {
      findUnique: async () => {
        reads.push('command');
        return state.command;
      },
    },
    paymentOperation: {
      findUnique: async () => {
        reads.push('operation');
        return state.operation;
      },
      findMany: async () => {
        reads.push('history');
        return state.history;
      },
    },
  };

  const prisma = {
    $transaction: async (
      callback: (client: typeof tx) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(
        options.isolationLevel,
        Prisma.TransactionIsolationLevel.RepeatableRead,
      );
      return callback(tx);
    },
  } as unknown as PrismaService;

  return {
    key,
    state,
    reads,
    service: new PaymentRecoveryPreviewService(prisma),
  };
}

describe('Stage 68B2A: Transactional Recovery Preview', () => {
  it('proposes confirmed Hold settlement', async () => {
    const f = fixture();
    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'confirm_hold');
    assert.equal(result.requiresLockedRevalidation, true);
    assert.deepEqual(f.reads, [
      'command',
      'operation',
      'history',
    ]);
  });

  it('recognizes an already confirmed Hold', async () => {
    const f = fixture();

    f.state.command.booking.status = 'HELD';
    f.state.command.booking.holdRef = 'hold-12';

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'no_action');
  });

  it('waits for UNKNOWN commands', async () => {
    const f = fixture();

    f.state.command.status = 'UNKNOWN';

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'wait');
    assert.deepEqual(f.reads, ['command']);
  });

  it('rejects missing journal evidence', async () => {
    const f = fixture();
    f.state.operation = null;

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'manual_review');
  });

  it('rejects mismatched journal amounts', async () => {
    const f = fixture();

    f.state.operation.amount = new Prisma.Decimal('100');

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'manual_review');
  });

  it('rejects inconsistent gateway evidence', async () => {
    const f = fixture();

    const wrong = JSON.stringify({ ok: false });
    f.state.command.gatewayResponse = wrong;
    f.state.operation.gatewayResponse = wrong;

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'manual_review');
  });

  it('rejects conflicting successful operations', async () => {
    const f = fixture();

    f.state.history.push({
      idempotencyKey: 'booking:12:hold:2',
      status: 'SUCCESS',
    });

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'manual_review');
  });

  it('rejects incomplete payment history', async () => {
    const f = fixture();
    f.state.history = [];

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'manual_review');
  });

  it('proposes settling a confirmed payout', async () => {
    const f = fixture();

    f.state.command.type = 'PAYOUT';
    f.state.command.bookingId = null;
    f.state.command.booking = null;
    f.state.command.payoutId = 5;
    f.state.command.payout = {
      status: 'PENDING',
      payoutAmount: new Prisma.Decimal('3500'),
    };

    f.state.operation.type = 'PAYOUT';
    f.state.operation.bookingId = null;
    f.state.operation.payoutId = 5;

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'mark_payout_paid');
    assert.equal(result.requiresLockedRevalidation, true);
  });

  it('proposes recording a definitive payout failure', async () => {
    const f = fixture();

    f.state.command.type = 'PAYOUT';
    f.state.command.status = 'ERROR';
    f.state.command.bookingId = null;
    f.state.command.booking = null;
    f.state.command.payoutId = 5;
    f.state.command.payout = {
      status: 'PENDING',
      payoutAmount: new Prisma.Decimal('3500'),
    };
    f.state.command.gatewayResponse =
      JSON.stringify({ ok: false, code: 'declined' });

    f.state.operation.type = 'PAYOUT';
    f.state.operation.status = 'ERROR';
    f.state.operation.bookingId = null;
    f.state.operation.payoutId = 5;
    f.state.operation.gatewayResponse =
      f.state.command.gatewayResponse;

    f.state.history[0].status = 'ERROR';

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'mark_payout_error');
  });

  it('does not settle Capture automatically', async () => {
    const f = fixture();

    f.state.command.type = 'CAPTURE';
    f.state.operation.type = 'CAPTURE';

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'manual_review');
  });

  it('handles a missing payment command', async () => {
    const f = fixture();
    f.state.command = null;

    const result = await f.service.preview(f.key);

    assert.equal(result.action, 'manual_review');
    assert.deepEqual(f.reads, ['command']);
  });
});
