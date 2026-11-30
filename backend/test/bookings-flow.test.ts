import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingsService } from '../src/modules/bookings/bookings.service.js';

type Mode =
  | 'success'
  | 'other-pending'
  | 'declined'
  | 'unknown'
  | 'cancel-during-hold'
  | 'void-failed'
  | 'confirm-failed';

type BookingRow = {
  id: number;
  gameId: number;
  playerId: number;
  status: string;
  holdRef: string | null;
  cancelReason: string | null;
};

function fixture(mode: Mode) {
  const events: string[] = [];
  let gameStatus = 'OPEN';

  const bookings: BookingRow[] = [{
    id: 1,
    gameId: 10,
    playerId: 1,
    status: 'HELD',
    holdRef: 'organizer-hold',
    cancelReason: null,
  }];

  if (mode === 'other-pending') {
    bookings.push({
      id: 3,
      gameId: 10,
      playerId: 3,
      status: 'PENDING',
      holdRef: null,
      cancelReason: null,
    });
  }

  const seatsTotal = mode === 'other-pending' ? 3 : 2;

  const tx: any = {
    $queryRaw: async () => {
      events.push('db:lock');
      return [{ game_id: 10 }];
    },
    game: {
      findUnique: async () => ({
        id: 10,
        status: gameStatus,
        seatsTotal,
        pricePerSeat: 3500,
        venueSlot: {
          startTime: new Date(Date.now() + 3_600_000),
        },
        bookings,
      }),
    },
    booking: {
      create: async ({ data }: any) => {
        events.push('db:reserve');
        const row: BookingRow = {
          ...data,
          id: 50,
          holdRef: null,
          cancelReason: null,
        };
        bookings.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = bookings.find(b => b.id === where.id);
        assert.ok(row);
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        if (
          mode === 'confirm-failed' &&
          data.status === 'HELD'
        ) {
          throw new Error('Database confirmation failed');
        }

        const row = bookings.find(
          b =>
            b.id === where.id &&
            b.gameId === where.gameId &&
            b.status === where.status,
        );

        if (!row) return { count: 0 };

        events.push(`db:${data.status}`);
        Object.assign(row, data);
        return { count: 1 };
      },
      count: async ({ where }: any) => bookings.filter(
        b =>
          b.gameId === where.gameId &&
          b.status === where.status,
      ).length,
    },
  };

  const prisma: any = {
    $transaction: async (fn: any) => fn(tx),
    paymentCard: {
      findFirst: async () => ({
        id: 5,
        cardToken: 'test-token',
      }),
    },
    paymentOperation: {
      count: async () => 0,
    },
  };

  const payments: any = {
    hold: async () => {
      events.push('payment:hold');

      if (mode === 'unknown') {
        throw new Error('Gateway timeout');
      }

      if (mode === 'declined') {
        return { ok: false, code: 'insufficient_funds' };
      }

      if (
        mode === 'cancel-during-hold' ||
        mode === 'void-failed'
      ) {
        gameStatus = 'CANCELLED';
      }

      return { ok: true, ref: 'test-hold-50' };
    },
    void: async () => {
      events.push('payment:void');
      return { ok: mode !== 'void-failed' };
    },
  };

  const notifications: any = {
    notify: async () => {
      events.push('notification');
    },
  };

  const queue: any = {
    add: async (job: any) => {
      events.push(`queue:${job.name}`);
    },
  };

  const games: any = {
    get: async () => {
      events.push('games:get');
      return { id: 10, status: gameStatus };
    },
  };

  const service = new BookingsService(
    prisma,
    {} as any,
    payments,
    {} as any,
    notifications,
    queue,
    games,
  );

  const book = () => service.book(
    { id: 2, role: 'PLAYER' } as any,
    10,
  );

  const current = () => bookings.find(b => b.playerId === 2);

  return { book, current, events };
}

describe('BookingsService: payment lifecycle', () => {
  it('confirms Hold before scheduling Capture', async () => {
    const f = fixture('success');

    await f.book();

    assert.equal(f.current()?.status, 'HELD');
    assert.equal(f.current()?.holdRef, 'test-hold-50');
    assert.ok(f.events.indexOf('db:reserve') <
              f.events.indexOf('payment:hold'));
    assert.ok(f.events.indexOf('payment:hold') <
              f.events.indexOf('db:HELD'));
    assert.ok(f.events.includes('queue:capture'));
    assert.ok(f.events.includes('notification'));
  });

  it('does not Capture while another seat is PENDING', async () => {
    const f = fixture('other-pending');

    await f.book();

    assert.equal(f.current()?.status, 'HELD');
    assert.ok(!f.events.includes('queue:capture'));
  });

  it('releases PENDING after a definitive refusal', async () => {
    const f = fixture('declined');

    await assert.rejects(f.book, /Недостаточно средств/);

    assert.equal(f.current()?.status, 'CANCELLED');
    assert.ok(f.events.includes('db:CANCELLED'));
    assert.ok(!f.events.includes('notification'));
  });

  it('retains PENDING after an unknown payment outcome', async () => {
    const f = fixture('unknown');

    await assert.rejects(f.book, /Статус платежа неизвестен/);

    assert.equal(f.current()?.status, 'PENDING');
    assert.ok(!f.events.includes('db:CANCELLED'));
    assert.ok(!f.events.includes('queue:capture'));
  });

  it('voids Hold when the game closes during payment', async () => {
    const f = fixture('cancel-during-hold');

    await assert.rejects(
      f.book,
      /Игра закрыта во время обработки платежа/,
    );

    assert.equal(f.current()?.status, 'CANCELLED');
    assert.ok(f.events.includes('payment:void'));
    assert.ok(!f.events.includes('queue:capture'));
  });

  it('retains PENDING when Hold reversal fails', async () => {
    const f = fixture('void-failed');

    await assert.rejects(
      f.book,
      /Не удалось подтвердить отмену заморозки/,
    );

    assert.equal(f.current()?.status, 'PENDING');
    assert.ok(f.events.includes('payment:void'));
    assert.ok(!f.events.includes('db:CANCELLED'));
  });

  it('retains PENDING when database confirmation fails', async () => {
    const f = fixture('confirm-failed');

    await assert.rejects(
      f.book,
      /подтверждение брони требует проверки/,
    );

    assert.equal(f.current()?.status, 'PENDING');
    assert.ok(!f.events.includes('db:CANCELLED'));
    assert.ok(!f.events.includes('queue:capture'));
  });
});