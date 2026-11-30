import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LifecycleService } from '../src/modules/games/lifecycle.service.js';

type Status = 'OPEN' | 'CANCELLED';
type BookingStatus = 'PENDING' | 'HELD' | 'PAID' | 'CANCELLED' | 'REFUNDED';

function setup(options: {
  gameStatus?: Status;
  bookingStatus?: BookingStatus;
  voidOk?: boolean;
  refundOk?: boolean;
  cancelDuringCapture?: boolean;
} = {}) {
  const events: string[] = [];
  let gameStatus: Status = options.gameStatus ?? 'OPEN';
  const booking = {
    id: 20, gameId: 10, playerId: 2,
    status: (options.bookingStatus ?? 'HELD') as BookingStatus,
    holdRef: 'hold-20', amount: 3500,
  };
  const updateBooking = async ({ where, data }: any) => {
    events.push(`booking:${data.status}`);
    if (where.status !== booking.status) return { count: 0 };
    booking.status = data.status;
    return { count: 1 };
  };
  const tx: any = {
    $queryRaw: async () => {
      events.push('db:lock');
      return [{ game_id: 10 }];
    },
    game: {
      findUnique: async () => ({ id: 10, status: gameStatus, venueSlotId: 5 }),
      updateMany: async ({ where, data }: any) => {
        events.push(`game:${data.status}`);
        if (gameStatus !== where.status) return { count: 0 };
        gameStatus = data.status;
        return { count: 1 };
      },
    },
    booking: { updateMany: updateBooking },
  };
  const prisma: any = {
    $transaction: async (fn: any) => fn(tx),
    game: {
      findUnique: async () => ({
        id: 10,
        status: gameStatus,
        seatsTotal: 1,
        minPlayers: 1,
        bookings: [booking],
      }),
    },
    booking: {
      findUniqueOrThrow: async () => booking,
      findMany: async () => booking.status === 'HELD' ? [booking] : [],
      updateMany: updateBooking,
      count: async () => ['PENDING', 'HELD', 'PAID'].includes(booking.status) ? 1 : 0,
    },
  };
  const payments: any = {
    gateway: { isHoldValid: async () => true },
    void: async () => {
      events.push('payment:void');
      return { ok: options.voidOk !== false, message: 'declined' };
    },
    refund: async () => {
      events.push('payment:refund');
      return { ok: options.refundOk !== false, message: 'declined' };
    },
    capture: async () => {
      events.push('payment:capture');
      if (options.cancelDuringCapture) gameStatus = 'CANCELLED';
      return { ok: true };
    },
  };
  const notifications: any = {
    notify: async () => { events.push('notify'); },
  };
  const redis: any = {
    withLock: async (_key: string, fn: () => Promise<unknown>) => fn(),
    publishChat: async () => { events.push('chat:revoke'); },
  };
  const queue: any = {
    remove: async () => { events.push('queue:remove'); },
  };
  const service = new LifecycleService(
    prisma, payments, notifications, redis, queue, {} as any,
  );
  return { service, booking, events, getGameStatus: () => gameStatus };
}

describe('Lifecycle cancellation payment barriers', () => {
  it('closes admission before Void and keeps the venue slot blocked', async () => {
    const f = setup();
    assert.equal(await f.service.cancel(10, 'organizer', 2), true);
    assert.equal(f.booking.status, 'CANCELLED');
    assert.equal(f.getGameStatus(), 'CANCELLED');
    assert.ok(f.events.indexOf('game:CANCELLED') < f.events.indexOf('payment:void'));
    assert.ok(f.events.includes('chat:revoke'));
  });

  it('does not free HELD booking when Void is declined', async () => {
    const f = setup({ voidOk: false });
    assert.equal(await f.service.cancel(10, 'admin', 5), true);
    assert.equal(f.booking.status, 'HELD');
    assert.equal(f.getGameStatus(), 'CANCELLED');
  });

  it('does not mark a paid booking REFUNDED when Refund fails', async () => {
    const f = setup({ bookingStatus: 'PAID', refundOk: false });
    await f.service.cancel(10, 'admin', 5);
    assert.equal(f.booking.status, 'PAID');
  });

  it('keeps in-flight PENDING unresolved during cancellation', async () => {
    const f = setup({ bookingStatus: 'PENDING' });
    assert.equal(await f.service.cancel(10, 'admin', 5), true);
    assert.equal(f.booking.status, 'PENDING');
    assert.ok(!f.events.includes('payment:void'));
  });

  it('retries an unsettled cancellation without re-opening the game', async () => {
    const f = setup({ gameStatus: 'CANCELLED', bookingStatus: 'PAID' });
    assert.equal(await f.service.cancel(10, 'admin', 5), false);
    assert.equal(f.booking.status, 'REFUNDED');
    assert.equal(f.getGameStatus(), 'CANCELLED');
  });

  it('does not cancel an individual booking after a failed Void', async () => {
    const f = setup({ voidOk: false });
    await assert.rejects(
      () => f.service.releaseBooking(20, 'player'),
      /Void failed/,
    );
    assert.equal(f.booking.status, 'HELD');
    assert.ok(!f.events.includes('chat:revoke'));
  });

  it('does not resurrect a cancelled game after gateway Capture', async () => {
    const f = setup({ cancelDuringCapture: true });
    const result = await f.service.capture(10, 'full');
    assert.equal(result, 'capture_reconciliation_required');
    assert.equal(f.getGameStatus(), 'CANCELLED');
    assert.equal(f.booking.status, 'HELD');
    assert.ok(!f.events.includes('booking:PAID'));
  });
});