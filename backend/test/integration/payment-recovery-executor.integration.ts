import assert from 'node:assert/strict';
import { before, after, describe, it } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/database/prisma.service.js';
import { PaymentRecoveryExecutorService } from '../../src/modules/payments/payment-recovery-executor.service.js';

const url = process.env.DATABASE_URL;
const expectedDb = process.env.STAGE_68B2C_DBNAME;

if (!url || !expectedDb || !/^squadgo_68b2c_[a-f0-9]{12}$/.test(expectedDb)) {
  throw new Error('Isolated test database required');
}

const parsed = new URL(url);

if (
  parsed.hostname !== '127.0.0.1' ||
  decodeURIComponent(parsed.pathname.slice(1)) !== expectedDb
) {
  throw new Error('Unsafe database connection refused');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url }),
});

const executor = new PaymentRecoveryExecutorService(
  prisma as unknown as PrismaService,
);

const previousApply = process.env.PAYMENT_RECOVERY_APPLY;

let playerId: number;
let landlordId: number;
let venueId: number;
let sportId: number;
let slotCounter = 0;

before(async () => {
  const rows = await prisma.$queryRaw<Array<{ name: string }>>`
    SELECT current_database() AS name
  `;

  assert.equal(rows[0]?.name, expectedDb);

  process.env.PAYMENT_RECOVERY_APPLY = 'enabled';

  const player = await prisma.user.create({
    data: {
      name: 'Recovery Test Player',
      email: 'player@68b2c.invalid',
      role: 'PLAYER',
    },
  });

  const landlord = await prisma.user.create({
    data: {
      name: 'Recovery Test Landlord',
      email: 'landlord@68b2c.invalid',
      role: 'LANDLORD',
    },
  });

  playerId = player.id;
  landlordId = landlord.id;

  const district = await prisma.district.create({
    data: {
      cityRu: 'Recovery City',
      cityKk: 'Recovery City',
      nameRu: 'Recovery District',
      nameKk: 'Recovery District',
    },
  });

  const sport = await prisma.sport.create({
    data: {
      nameRu: 'Recovery Sport',
      nameKk: 'Recovery Sport',
    },
  });

  sportId = sport.id;

  const venue = await prisma.venue.create({
    data: {
      ownerId: landlordId,
      districtId: district.id,
      name: 'Recovery Venue',
      address: 'Integration Test Address',
    },
  });

  venueId = venue.id;
});

after(async () => {
  if (previousApply === undefined) {
    delete process.env.PAYMENT_RECOVERY_APPLY;
  } else {
    process.env.PAYMENT_RECOVERY_APPLY = previousApply;
  }

  await prisma.$disconnect();
});

async function createGame(status: 'OPEN' | 'COMPLETED' = 'OPEN') {
  slotCounter++;

  const startTime = new Date(
    Date.now() + (slotCounter + 2) * 4 * 3600_000,
  );

  const slot = await prisma.venueSlot.create({
    data: {
      venueId,
      startTime,
      endTime: new Date(startTime.getTime() + 3600_000),
      pricePerHour: new Prisma.Decimal(1000),
    },
  });

  return prisma.game.create({
    data: {
      organizerId: playerId,
      venueSlotId: slot.id,
      sportId,
      seatsTotal: 5,
      minPlayers: 3,
      pricePerSeat: new Prisma.Decimal(3500),
      status,
    },
  });
}

async function createHold(
  status: 'SUCCESS' | 'ERROR' | 'UNKNOWN' = 'SUCCESS',
) {
  const game = await createGame();

  const booking = await prisma.booking.create({
    data: {
      gameId: game.id,
      playerId,
      amount: new Prisma.Decimal(3500),
      status: 'PENDING',
    },
  });

  const key = `booking:${booking.id}:hold:1`;
  const ref = `test-hold-${booking.id}`;

  const response =
    status === 'SUCCESS'
      ? JSON.stringify({ ok: true, ref })
      : status === 'ERROR'
        ? JSON.stringify({ ok: false, code: 'declined' })
        : null;

  await prisma.paymentCommand.create({
    data: {
      idempotencyKey: key,
      bookingId: booking.id,
      type: 'HOLD',
      amount: booking.amount,
      status,
      gatewayResponse: response,
    },
  });

  if (status !== 'UNKNOWN') {
    await prisma.paymentOperation.create({
      data: {
        idempotencyKey: key,
        bookingId: booking.id,
        type: 'HOLD',
        amount: booking.amount,
        status,
        gatewayResponse: response,
      },
    });
  }

  return { game, booking, key, ref };
}

async function createPayout(status: 'SUCCESS' | 'ERROR') {
  const game = await createGame('COMPLETED');

  const payout = await prisma.payout.create({
    data: {
      gameId: game.id,
      landlordId,
      grossAmount: new Prisma.Decimal(4000),
      commissionAmount: new Prisma.Decimal(500),
      payoutAmount: new Prisma.Decimal(3500),
      status: 'PENDING',
    },
  });

  const key = `payout:${payout.id}:payout:1`;

  const response =
    status === 'SUCCESS'
      ? JSON.stringify({
          ok: true,
          ref: `test-payout-${payout.id}`,
        })
      : JSON.stringify({
          ok: false,
          code: 'declined',
        });

  await prisma.paymentCommand.create({
    data: {
      idempotencyKey: key,
      payoutId: payout.id,
      type: 'PAYOUT',
      amount: payout.payoutAmount,
      status,
      gatewayResponse: response,
    },
  });

  await prisma.paymentOperation.create({
    data: {
      idempotencyKey: key,
      payoutId: payout.id,
      type: 'PAYOUT',
      amount: payout.payoutAmount,
      status,
      gatewayResponse: response,
    },
  });

  return { game, payout, key };
}

describe('68B2C: Real PostgreSQL Recovery', () => {
  it('confirms Hold exactly once', async () => {
    const f = await createHold();

    const first = await executor.execute(f.key);
    const second = await executor.execute(f.key);

    assert.equal(first.status, 'applied');
    assert.equal(second.status, 'skipped');

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: f.booking.id },
    });

    assert.equal(booking.status, 'HELD');
    assert.equal(booking.holdRef, f.ref);
  });

  it('serializes concurrent recovery calls', async () => {
    const f = await createHold();

    const results = await Promise.all([
      executor.execute(f.key),
      executor.execute(f.key),
    ]);

    assert.deepEqual(
      results.map(r => r.status).sort(),
      ['applied', 'skipped'],
    );

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: f.booking.id },
    });

    assert.equal(booking.status, 'HELD');
  });

  it('does not confirm Hold on cancelled game', async () => {
    const f = await createHold();

    await prisma.game.update({
      where: { id: f.game.id },
      data: {
        status: 'CANCELLED',
        cancelReason: 'admin',
      },
    });

    const result = await executor.execute(f.key);

    assert.equal(result.status, 'manual_review');

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: f.booking.id },
    });

    assert.equal(booking.status, 'PENDING');
  });

  it('waits for Game lock and detects cancellation', async () => {
    const f = await createHold();
    let finished = false;
    let pending: ReturnType<typeof executor.execute> | undefined;

    await prisma.$transaction(async tx => {
      await tx.$queryRaw`
        SELECT "game_id"
        FROM "Game"
        WHERE "game_id" = ${f.game.id}
        FOR UPDATE
      `;

      pending = executor.execute(f.key);

      void pending.then(
        () => { finished = true; },
        () => { finished = true; },
      );

      await delay(200);

      assert.equal(finished, false);

      await tx.game.update({
        where: { id: f.game.id },
        data: {
          status: 'CANCELLED',
          cancelReason: 'admin',
        },
      });
    });

    assert.ok(pending);

    const result = await pending;

    assert.equal(result.status, 'manual_review');
  });

  it('settles successful Payout exactly once', async () => {
    const f = await createPayout('SUCCESS');

    const first = await executor.execute(f.key);
    const second = await executor.execute(f.key);

    assert.equal(first.status, 'applied');
    assert.equal(second.status, 'skipped');

    const payout = await prisma.payout.findUniqueOrThrow({
      where: { id: f.payout.id },
    });

    assert.equal(payout.status, 'PAID');
    assert.ok(payout.paidAt instanceof Date);
  });

  it('records definitive Payout failure', async () => {
    const f = await createPayout('ERROR');

    const result = await executor.execute(f.key);

    assert.equal(result.status, 'applied');
    assert.equal(result.action, 'mark_payout_error');

    const payout = await prisma.payout.findUniqueOrThrow({
      where: { id: f.payout.id },
    });

    assert.equal(payout.status, 'ERROR');
    assert.equal(payout.paidAt, null);
  });

  it('never settles UNKNOWN Hold', async () => {
    const f = await createHold('UNKNOWN');

    const result = await executor.execute(f.key);

    assert.equal(result.status, 'wait');

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: f.booking.id },
    });

    assert.equal(booking.status, 'PENDING');
  });

  it('rejects inconsistent payment journal', async () => {
    const f = await createHold();

    await prisma.paymentCommand.update({
      where: { idempotencyKey: f.key },
      data: { amount: new Prisma.Decimal(3499) },
    });

    const result = await executor.execute(f.key);

    assert.equal(result.status, 'manual_review');

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: f.booking.id },
    });

    assert.equal(booking.status, 'PENDING');
  });

  it('rejects multiple payment commands', async () => {
    const f = await createHold();

    await prisma.paymentCommand.create({
      data: {
        idempotencyKey: `booking:${f.booking.id}:hold:2`,
        bookingId: f.booking.id,
        type: 'HOLD',
        amount: f.booking.amount,
        status: 'UNKNOWN',
      },
    });

    const result = await executor.execute(f.key);

    assert.equal(result.status, 'manual_review');
  });
});
