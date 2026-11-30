import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  readPaymentRecoveryConfig,
  type PaymentRecoveryMode,
} from '../src/modules/payments/payment-recovery.config.js';
import {
  PaymentRecoveryService,
} from '../src/modules/payments/payment-recovery.service.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import type { PaymentsService } from '../src/modules/payments/payments.service.js';

type Outcome =
  | 'not_found'
  | 'unresolved'
  | 'already_recorded'
  | 'reconciled';

function configuration(mode: PaymentRecoveryMode) {
  return {
    mode,
    intervalMs: 60_000,
    minAgeMs: 120_000,
    batchSize: 25,
  };
}

function fixture(
  keys: string[],
  resolve: (key: string) => Promise<Outcome>,
) {
  const calls: string[] = [];
  const queries: unknown[] = [];

  const prisma = {
    paymentCommand: {
      findMany: async (query: unknown) => {
        queries.push(query);
        return keys.map((idempotencyKey) => ({ idempotencyKey }));
      },
    },
  } as unknown as PrismaService;

  const payments = {
    reconcileCommand: async (key: string) => {
      calls.push(key);
      return resolve(key);
    },
  } as unknown as PaymentsService;

  return {
    service: new PaymentRecoveryService(prisma, payments),
    calls,
    queries,
  };
}

describe('Stage 68A: Payment Recovery', () => {
  it('is disabled by default', () => {
    assert.equal(readPaymentRecoveryConfig({}).mode, 'off');
  });

  it('accepts explicit scan and reconcile modes', () => {
    assert.equal(
      readPaymentRecoveryConfig({ PAYMENT_RECOVERY_MODE: 'scan' }).mode,
      'scan',
    );

    assert.equal(
      readPaymentRecoveryConfig({ PAYMENT_RECOVERY_MODE: 'reconcile' }).mode,
      'reconcile',
    );
  });

  it('rejects invalid mode and unsafe scheduling values', () => {
    assert.throws(
      () => readPaymentRecoveryConfig({ PAYMENT_RECOVERY_MODE: 'charge' }),
      /Invalid PAYMENT_RECOVERY_MODE/,
    );

    assert.throws(
      () => readPaymentRecoveryConfig({
        PAYMENT_RECOVERY_INTERVAL_MS: '10',
      }),
      /Invalid PAYMENT_RECOVERY_INTERVAL_MS/,
    );
  });

  it('does not query the database when disabled', async () => {
    const f = fixture(['a'], async () => 'reconciled');

    const report = await f.service.runBatch(configuration('off'));

    assert.equal(report.scanned, 0);
    assert.equal(f.queries.length, 0);
    assert.deepEqual(f.calls, []);
  });

  it('scans without reconciling or writing', async () => {
    const f = fixture(['a', 'b'], async () => 'reconciled');

    const report = await f.service.runBatch(configuration('scan'));

    assert.equal(report.scanned, 2);
    assert.equal(report.unresolved, 2);
    assert.equal(report.reconciled, 0);
    assert.deepEqual(f.calls, []);
  });

  it('reconciles known results and retains unknown outcomes', async () => {
    const f = fixture(
      ['a', 'b', 'c'],
      async (key) => {
        if (key === 'a') return 'reconciled';
        if (key === 'b') return 'already_recorded';
        return 'unresolved';
      },
    );

    const report = await f.service.runBatch(
      configuration('reconcile'),
    );

    assert.equal(report.scanned, 3);
    assert.equal(report.reconciled, 1);
    assert.equal(report.alreadyRecorded, 1);
    assert.equal(report.unresolved, 1);
    assert.deepEqual(f.calls, ['a', 'b', 'c']);
  });

  it('continues safely after an individual recovery error', async () => {
    const f = fixture(
      ['bad', 'good'],
      async (key) => {
        if (key === 'bad') throw new Error('gateway timeout');
        return 'reconciled';
      },
    );

    const report = await f.service.runBatch(
      configuration('reconcile'),
    );

    assert.equal(report.errors, 1);
    assert.equal(report.reconciled, 1);
    assert.deepEqual(f.calls, ['bad', 'good']);
  });

  it('limits queries to old unresolved commands', async () => {
    const f = fixture([], async () => 'unresolved');

    await f.service.runBatch(configuration('scan'));

    const query = f.queries[0] as {
      take: number;
      where: {
        status: { in: string[] };
        createdAt: { lte: Date };
      };
    };

    assert.equal(query.take, 25);
    assert.deepEqual(query.where.status.in, ['PENDING', 'UNKNOWN']);
    assert.ok(query.where.createdAt.lte instanceof Date);
    assert.ok(
      query.where.createdAt.lte.getTime() <= Date.now() - 60_000,
    );
  });
});