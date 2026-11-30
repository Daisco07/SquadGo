import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PaymentsService } from '../src/modules/payments/payments.service.js';

type Result = { ok: boolean; ref?: string; code?: string };

function fixture(mode: 'success' | 'declined' | 'timeout' | 'journal-error' = 'success') {
  const events: string[] = [];
  let command: any = null;
  let operation: any = null;
  let gatewayCalls = 0;
  const prisma: any = {
    paymentOperation: {
      findUnique: async () => operation,
      create: async ({ data }: any) => {
        events.push('operation:create');
        if (mode === 'journal-error') throw new Error('Journal write failed');
        operation = { ...data };
      },
    },
    paymentCommand: {
      create: async ({ data }: any) => {
        events.push('command:create');
        if (command) throw Object.assign(new Error('unique'), { code: 'P2002' });
        command = { ...data };
      },
      findUnique: async () => command,
      update: async ({ data }: any) => {
        events.push(`command:${data.status}`);
        assert.ok(command);
        Object.assign(command, data);
      },
      updateMany: async ({ where, data }: any) => {
        assert.ok(command);

        if (
          command.idempotencyKey !== where.idempotencyKey ||
          !where.status.in.includes(command.status)
        ) {
          return { count: 0 };
        }

        events.push(`command:${data.status}`);
        Object.assign(command, data);

        return { count: 1 };
      },
    },
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
  };
  const gateway: any = {
    hold: async (): Promise<Result> => {
      gatewayCalls++;
      events.push('gateway:hold');
      if (mode === 'timeout') throw new Error('Gateway timeout');
      if (mode === 'declined') return { ok: false, code: 'insufficient_funds' };
      return { ok: true, ref: 'hold-123' };
    },
  };
  const service = new PaymentsService(prisma, gateway);
  return {
    service,
    events,
    command: () => command,
    operation: () => operation,
    gatewayCalls: () => gatewayCalls,
  };
}

describe('Durable payment command journal', () => {
  it('persists the intent before the gateway call', async () => {
    const f = fixture();
    const result = await f.service.hold(50, 'token', 3500, 1);
    assert.deepEqual(result, { ok: true, ref: 'hold-123' });
    assert.deepEqual(f.events, [
      'command:create', 'gateway:hold',
      'operation:create', 'command:SUCCESS',
    ]);
    assert.equal(f.command().status, 'SUCCESS');
    assert.equal(f.command().idempotencyKey, 'booking:50:hold:1');
    assert.equal(f.operation().status, 'SUCCESS');
  });

  it('records a definitive decline as ERROR', async () => {
    const f = fixture('declined');
    assert.deepEqual(await f.service.hold(50, 'token', 3500, 1), {
      ok: false, code: 'insufficient_funds',
    });
    assert.equal(f.command().status, 'ERROR');
    assert.equal(f.operation().status, 'ERROR');
  });

  it('retains UNKNOWN intent after gateway timeout', async () => {
    const f = fixture('timeout');
    await assert.rejects(
      () => f.service.hold(50, 'token', 3500, 1),
      /Gateway timeout/,
    );
    assert.equal(f.command().status, 'UNKNOWN');
    assert.equal(f.operation(), null);
  });

  it('retains UNKNOWN intent when the payment journal fails', async () => {
    const f = fixture('journal-error');
    await assert.rejects(
      () => f.service.hold(50, 'token', 3500, 1),
      /Journal write failed/,
    );
    assert.equal(f.command().status, 'UNKNOWN');
  });

  it('returns the stored result without calling the gateway twice', async () => {
    const f = fixture();
    await f.service.hold(50, 'token', 3500, 1);
    const result = await f.service.hold(50, 'token', 3500, 1);
    assert.deepEqual(result, { ok: true, ref: 'hold-123' });
    assert.equal(f.gatewayCalls(), 1);
  });

  it('blocks a second call while the same command is unresolved', async () => {
    let entered!: () => void;
    let finish!: () => void;
    const firstStarted = new Promise<void>((resolve) => { entered = resolve; });
    const firstMayFinish = new Promise<void>((resolve) => { finish = resolve; });
    const f = fixture();
    const original = (f.service as any).gateway;
    original.hold = async () => {
      entered();
      await firstMayFinish;
      return { ok: true, ref: 'hold-123' };
    };

    const first = f.service.hold(50, 'token', 3500, 1);
    await firstStarted;
    await assert.rejects(
      () => f.service.hold(50, 'token', 3500, 1),
      /PAYMENT_COMMAND_UNRESOLVED/,
    );
    finish();
    assert.deepEqual(await first, { ok: true, ref: 'hold-123' });
  });
});