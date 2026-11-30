import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PaymentsService } from '../src/modules/payments/payments.service.js';
import {
  TestPaymentGateway,
} from '../src/modules/payments/test-gateway.js';

type Result = {
  ok: boolean;
  ref?: string;
  code?: string;
};

function fixture(
  result: Result | null,
  options: {
    missing?: boolean;
    completed?: boolean;
    conflicting?: boolean;
  } = {},
) {
  const key = 'booking:50:hold:1';
  const events: string[] = [];

  let command: any = options.missing
    ? null
    : {
        idempotencyKey: key,
        bookingId: 50,
        payoutId: null,
        type: 'HOLD',
        amount: 3500,
        status: options.completed ? 'SUCCESS' : 'UNKNOWN',
        gatewayResponse: options.completed
          ? JSON.stringify({ ok: true, ref: 'hold-50' })
          : null,
      };

  let operation: any = options.completed
    ? { ...command, status: 'SUCCESS' }
    : null;

  if (options.conflicting) {
    operation = {
      ...command,
      type: 'CAPTURE',
      status: 'SUCCESS',
      gatewayResponse: JSON.stringify(result),
    };
  }

  let lookups = 0;

  const tx: any = {
    $queryRaw: async () => {
      events.push('lock');
      return [{ idempotency_key: key }];
    },
    paymentCommand: {
      findUnique: async () => command,
      update: async ({ data }: any) => {
        events.push('command:update');
        command = { ...command, ...data };
        return command;
      },
    },
    paymentOperation: {
      findUnique: async () => operation,
      create: async ({ data }: any) => {
        events.push('operation:create');
        operation = { ...data };
        return operation;
      },
    },
  };

  const prisma: any = {
    ...tx,
    $transaction: async (fn: any) => fn(tx),
  };

  const gateway: any = {
    resultByIdempotencyKey: async (requestedKey: string) => {
      assert.equal(requestedKey, key);
      lookups++;
      events.push('gateway:lookup');
      return result;
    },
  };

  const service = new PaymentsService(prisma, gateway);

  return {
    key,
    service,
    events,
    getCommand: () => command,
    getOperation: () => operation,
    getLookups: () => lookups,
  };
}

describe('Gateway read-only result lookup', () => {
  it('reads a stored idempotent result', async () => {
    const calls: string[] = [];

    const redis: any = {
      client: {
        get: async (key: string) => {
          calls.push(key);
          return JSON.stringify({ ok: true, ref: 'hold-50' });
        },
      },
    };

    const gateway = new TestPaymentGateway(redis);

    assert.deepEqual(
      await gateway.resultByIdempotencyKey('booking:50:hold:1'),
      { ok: true, ref: 'hold-50' },
    );

    assert.deepEqual(calls, [
      'gw:idem:booking:50:hold:1',
    ]);
  });

  it('returns null when no result was stored', async () => {
    const gateway = new TestPaymentGateway({
      client: { get: async () => null },
    } as any);

    assert.equal(
      await gateway.resultByIdempotencyKey('missing'),
      null,
    );
  });
});

describe('Payment command reconciliation', () => {
  it('restores a successful Hold without charging again', async () => {
    const f = fixture({ ok: true, ref: 'hold-50' });

    assert.equal(
      await f.service.reconcileCommand(f.key),
      'reconciled',
    );

    assert.equal(f.getCommand().status, 'SUCCESS');
    assert.equal(f.getOperation().status, 'SUCCESS');

    assert.deepEqual(f.events, [
      'gateway:lookup',
      'lock',
      'operation:create',
      'command:update',
    ]);
  });

  it('restores a definitive payment decline', async () => {
    const f = fixture({
      ok: false,
      code: 'insufficient_funds',
    });

    assert.equal(
      await f.service.reconcileCommand(f.key),
      'reconciled',
    );

    assert.equal(f.getCommand().status, 'ERROR');
    assert.equal(f.getOperation().status, 'ERROR');
  });

  it('retains UNKNOWN when gateway evidence is missing', async () => {
    const f = fixture(null);

    assert.equal(
      await f.service.reconcileCommand(f.key),
      'unresolved',
    );

    assert.equal(f.getCommand().status, 'UNKNOWN');
    assert.equal(f.getOperation(), null);
    assert.deepEqual(f.events, ['gateway:lookup']);
  });

  it('does not duplicate an already recorded payment', async () => {
    const f = fixture(null, { completed: true });

    assert.equal(
      await f.service.reconcileCommand(f.key),
      'already_recorded',
    );

    assert.equal(f.getLookups(), 0);
    assert.deepEqual(f.events, []);
  });

  it('rejects inconsistent journal entries', async () => {
    const f = fixture(
      { ok: true, ref: 'hold-50' },
      { conflicting: true },
    );

    await assert.rejects(
      () => f.service.reconcileCommand(f.key),
      /Conflicting payment operation journal/,
    );

    assert.equal(f.getCommand().status, 'UNKNOWN');
    assert.equal(f.getOperation().type, 'CAPTURE');
  });

  it('reports a missing command without querying gateway', async () => {
    const f = fixture(null, { missing: true });

    assert.equal(
      await f.service.reconcileCommand(f.key),
      'not_found',
    );

    assert.equal(f.getLookups(), 0);
  });
});