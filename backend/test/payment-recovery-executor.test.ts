import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { Prisma } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import {
  PaymentRecoveryExecutorService,
} from '../src/modules/payments/payment-recovery-executor.service.js';

const previousFlag = process.env.PAYMENT_RECOVERY_APPLY;

after(() => {
  if (previousFlag === undefined) {
    delete process.env.PAYMENT_RECOVERY_APPLY;
  } else {
    process.env.PAYMENT_RECOVERY_APPLY = previousFlag;
  }
});

function fixture() {
  process.env.PAYMENT_RECOVERY_APPLY = 'enabled';

  const key = 'booking:12:hold:1';
  const gameId = 7;
  const amount = new Prisma.Decimal('3500.00');
  const events: string[] = [];

  const command: any = {
    idempotencyKey: key,
    type: 'HOLD',
    bookingId: 12,
    payoutId: null,
    status: 'SUCCESS',
    amount,
    gatewayResponse: JSON.stringify({
      ok: true,
      ref: 'hold-12',
    }),
    booking: {
      gameId,
      status: 'PENDING',
      holdRef: null,
      cancelReason: null,
      amount,
    },
    payout: null,
  };

  const journal: any = {
    idempotencyKey: key,
    type: 'HOLD',
    bookingId: 12,
    payoutId: null,
    status: 'SUCCESS',
    amount,
    gatewayResponse: command.gatewayResponse,
  };

  const state = {
    command,
    journal,
    game: {
      status: 'OPEN',
      cancelReason: null as string | null,
    },
    commands: [{ idempotencyKey: key }],
    operations: [journal],
    updateCount: 0,
    forceUpdateFailure: false,
    afterCommandLock: null as (() => void) | null,
  };

  const tx: any = {
    paymentCommand: {
      findUnique: async ({ select }: any) => {
        events.push(select ? 'discover' : 'revalidate');

        if (!state.command) return null;

        return select
          ? {
              type: state.command.type,
              bookingId: state.command.bookingId,
              payoutId: state.command.payoutId,
            }
          : state.command;
      },
      findMany: async () => {
        events.push('command-history');
        return state.commands;
      },
    },
    booking: {
      findUnique: async () => ({ gameId }),
      updateMany: async ({ where, data }: any) => {
        events.push('update-booking');
        state.updateCount++;

        const booking = state.command.booking;

        if (
          state.forceUpdateFailure ||
          booking.status !== where.status ||
          booking.holdRef !== where.holdRef ||
          booking.cancelReason !== where.cancelReason
        ) {
          return { count: 0 };
        }

        Object.assign(booking, data);
        return { count: 1 };
      },
    },
    payout: {
      findUnique: async () => ({ gameId }),
      updateMany: async ({ where, data }: any) => {
        events.push('update-payout');
        state.updateCount++;

        const payout = state.command.payout;

        if (
          state.forceUpdateFailure ||
          payout.status !== where.status ||
          payout.paidAt !== where.paidAt
        ) {
          return { count: 0 };
        }

        Object.assign(payout, data);
        return { count: 1 };
      },
    },
    game: {
      findUnique: async () => {
        events.push('read-game');
        return state.game;
      },
    },
    paymentOperation: {
      findMany: async () => {
        events.push('operation-history');
        return state.operations;
      },
    },
    $queryRaw: async (parts: TemplateStringsArray) => {
      const sql = parts.join('');

      if (sql.includes('"Game"')) {
        events.push('lock-game');
        return [{ game_id: gameId }];
      }

      if (sql.includes('"Booking"')) {
        events.push('lock-booking');
        return [{ booking_id: 12 }];
      }

      if (sql.includes('"Payout"')) {
        events.push('lock-payout');
        return [{ payout_id: 5 }];
      }

      if (sql.includes('"PaymentCommand"')) {
        events.push('lock-command');
        state.afterCommandLock?.();
        return [{ idempotency_key: key }];
      }

      throw new Error('Unexpected SQL lock');
    },
  };

  const prisma: any = {
    $transaction: async (callback: any, options: any) => {
      assert.equal(
        options.isolationLevel,
        Prisma.TransactionIsolationLevel.ReadCommitted,
      );
      return callback(tx);
    },
  };

  const service = new PaymentRecoveryExecutorService(
    prisma as PrismaService,
  );

  function asPayout(status: 'SUCCESS' | 'ERROR' = 'SUCCESS') {
    state.command.type = 'PAYOUT';
    state.command.bookingId = null;
    state.command.payoutId = 5;
    state.command.booking = null;
    state.command.payout = {
      gameId,
      status: 'PENDING',
      paidAt: null,
      payoutAmount: amount,
    };

    state.journal.type = 'PAYOUT';
    state.journal.bookingId = null;
    state.journal.payoutId = 5;

    state.game.status = 'COMPLETED';

    if (status === 'ERROR') {
      state.command.status = 'ERROR';
      state.journal.status = 'ERROR';
      state.command.gatewayResponse = JSON.stringify({
        ok: false,
        code: 'declined',
      });
      state.journal.gatewayResponse =
        state.command.gatewayResponse;
    }
  }

  return {
    key,
    state,
    events,
    service,
    asPayout,
  };
}

describe('Stage 68B2B: Locked Recovery Executor', () => {
  it('does nothing while the feature is disabled', async () => {
    const f = fixture();
    delete process.env.PAYMENT_RECOVERY_APPLY;

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'disabled');
    assert.deepEqual(f.events, []);
  });

  it('confirms a Hold after locking and verification', async () => {
    const f = fixture();

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'applied');
    assert.equal(result.action, 'confirm_hold');
    assert.equal(f.state.command.booking.status, 'HELD');
    assert.equal(f.state.command.booking.holdRef, 'hold-12');

    const locks = f.events.filter((event) =>
      event.startsWith('lock-'),
    );

    assert.deepEqual(locks, [
      'lock-game',
      'lock-booking',
      'lock-command',
    ]);

    assert.ok(
      f.events.indexOf('update-booking') >
        f.events.indexOf('operation-history'),
    );
  });

  it('does not apply a confirmed Hold twice', async () => {
    const f = fixture();

    const first = await f.service.execute(f.key);
    const second = await f.service.execute(f.key);

    assert.equal(first.status, 'applied');
    assert.equal(second.status, 'skipped');
    assert.equal(f.state.updateCount, 1);
  });

  it('does not release a failed Hold automatically', async () => {
    const f = fixture();

    f.state.command.status = 'ERROR';
    f.state.journal.status = 'ERROR';

    f.state.command.gatewayResponse = JSON.stringify({
      ok: false,
      code: 'declined',
    });
    f.state.journal.gatewayResponse =
      f.state.command.gatewayResponse;

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'manual_review');
    assert.equal(f.state.updateCount, 0);
  });

  it('waits for unresolved payment evidence', async () => {
    const f = fixture();

    f.state.command.status = 'UNKNOWN';

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'wait');
    assert.equal(f.state.updateCount, 0);
  });

  it('rejects missing journal entries', async () => {
    const f = fixture();

    f.state.operations = [];

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'manual_review');
    assert.equal(f.state.updateCount, 0);
  });

  it('rejects multiple commands for one booking', async () => {
    const f = fixture();

    f.state.commands.push({
      idempotencyKey: 'booking:12:hold:2',
    });

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'manual_review');
    assert.equal(f.state.updateCount, 0);
  });

  it('rejects Hold confirmation after cancellation', async () => {
    const f = fixture();

    f.state.game.status = 'CANCELLED';

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'manual_review');
    assert.equal(f.state.updateCount, 0);
  });

  it('revalidates a changed command after locking', async () => {
    const f = fixture();

    f.state.afterCommandLock = () => {
      f.state.command.status = 'UNKNOWN';
    };

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'wait');
    assert.equal(f.state.updateCount, 0);
  });

  it('settles a confirmed payout', async () => {
    const f = fixture();
    f.asPayout();

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'applied');
    assert.equal(result.action, 'mark_payout_paid');
    assert.equal(f.state.command.payout.status, 'PAID');
    assert.ok(f.state.command.payout.paidAt instanceof Date);

    const locks = f.events.filter((event) =>
      event.startsWith('lock-'),
    );

    assert.deepEqual(locks, [
      'lock-game',
      'lock-payout',
      'lock-command',
    ]);
  });

  it('records a definitive payout failure', async () => {
    const f = fixture();
    f.asPayout('ERROR');

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'applied');
    assert.equal(result.action, 'mark_payout_error');
    assert.equal(f.state.command.payout.status, 'ERROR');
    assert.equal(f.state.command.payout.paidAt, null);
  });

  it('does not settle payout before game completion', async () => {
    const f = fixture();
    f.asPayout();

    f.state.game.status = 'FULL';

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'manual_review');
    assert.equal(f.state.updateCount, 0);
  });

  it('rejects a failed compare-and-swap update', async () => {
    const f = fixture();
    f.state.forceUpdateFailure = true;

    await assert.rejects(
      () => f.service.execute(f.key),
      /compare-and-swap failed/,
    );

    assert.equal(f.state.command.booking.status, 'PENDING');
  });

  it('does not execute unsupported Capture recovery', async () => {
    const f = fixture();

    f.state.command.type = 'CAPTURE';
    f.state.journal.type = 'CAPTURE';

    const result = await f.service.execute(f.key);

    assert.equal(result.status, 'manual_review');
    assert.equal(f.state.updateCount, 0);
  });

  it('rejects an invalid idempotency key', async () => {
    const f = fixture();

    const result = await f.service.execute('x'.repeat(101));

    assert.equal(result.status, 'manual_review');
    assert.deepEqual(f.events, []);
  });
});
