import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeKzPhone } from '../src/modules/auth/phone.js';
import { validateStart } from '../src/modules/games/games.service.js';
import { venueDayRange, hours } from '../src/common/time.js';
import { mapPrismaError, sqlState } from '../src/common/filters/prisma-exception.filter.js';
import { presentGame } from '../src/modules/games/game.presenter.js';
import { Prisma } from '../src/generated/prisma/client.js';

describe('FR-01: номер телефона Казахстана', () => {
  it('приводит разные форматы к +7XXXXXXXXXX', () => {
    assert.equal(normalizeKzPhone('+7 (701) 123-45-67'), '+77011234567');
    assert.equal(normalizeKzPhone('87011234567'), '+77011234567');
    assert.equal(normalizeKzPhone('7011234567'), '+77011234567');
  });
  it('отклоняет не мобильные и чужие номера', () => {
    assert.equal(normalizeKzPhone('+7 495 123-45-67'), null); // Москва
    assert.equal(normalizeKzPhone('12345'), null);
  });
});

describe('FR-17: время создания игры', () => {
  const now = new Date('2026-11-20T10:00:00Z');
  it('не раньше чем за 4 часа до начала', () => {
    assert.equal(validateStart(new Date(now.getTime() + hours(3.9)), now, 4, 7), 'TOO_SOON');
    assert.equal(validateStart(new Date(now.getTime() + hours(4)), now, 4, 7), null);
  });
  it('не позже срока холда', () => {
    assert.equal(validateStart(new Date(now.getTime() + hours(24 * 7 + 1)), now, 4, 7), 'TOO_LATE');
    assert.equal(validateStart(new Date(now.getTime() + hours(24 * 7)), now, 4, 7), null);
  });
});

describe('NFR-08: день площадки в UTC', () => {
  it('сутки по Алматы (UTC+5) начинаются в 19:00 UTC предыдущего дня', () => {
    const { start, end } = venueDayRange('2026-11-21');
    assert.equal(start.toISOString(), '2026-11-20T19:00:00.000Z');
    assert.equal(end.toISOString(), '2026-11-21T19:00:00.000Z');
  });
});

describe('Ошибки базы → HTTP', () => {
  it('пересечение часов площадки (EXCLUDE, 23P01) → 409', () => {
    const err = { message: 'x', cause: { originalCode: '23P01' } };
    assert.equal(sqlState(err), '23P01');
    assert.equal(mapPrismaError(err)?.status, 409);
  });
  it('нарушение CHECK (23514) → 400', () => {
    assert.equal(mapPrismaError({ cause: { originalCode: '23514' } })?.status, 400);
  });
});

describe('Карточка игры: места вычисляются, а не хранятся (неделя 8)', () => {
  const base = {
    id: 1, organizerId: 10, venueSlotId: 5, sportId: 1, seatsTotal: 10, minPlayers: 8,
    pricePerSeat: new Prisma.Decimal('3500.00'), status: 'OPEN' as const, cancelReason: null, cancelledById: null, createdAt: new Date(),
    sport: { id: 1, nameRu: 'Футбол', nameKk: 'Футбол' },
    organizer: { id: 10, name: 'Алексей', photoUrl: null },
    venueSlot: {
      id: 5, venueId: 2, startTime: new Date(), endTime: new Date(), pricePerHour: new Prisma.Decimal(20000), status: 'BLOCKED' as const,
      venue: { id: 2, ownerId: 3, districtId: 1, name: 'Старт', address: 'Абая, 100', createdAt: new Date(), deletedAt: null, district: { id: 1, cityRu: 'Алматы', cityKk: 'Алматы', nameRu: 'Бостандыкский', nameKk: 'Бостандық' } },
    },
    bookings: [
      { id: 1, playerId: 10, status: 'HELD' as const, cancelReason: null, attended: null },
      { id: 2, playerId: 11, status: 'HELD' as const, cancelReason: null, attended: null },
      { id: 3, playerId: 12, status: 'CANCELLED' as const, cancelReason: 'excluded', attended: null },
    ],
  };

  it('отменённые брони не занимают место', () => {
    const g = presentGame(base, 11);
    assert.equal(g.seatsTaken, 2);
    assert.equal(g.seatsFree, 8);
    assert.equal(g.pricePerSeat, 3500);
  });
  it('PENDING занимает место, но не открывает чат', () => {
    const pendingGame = {
      ...base,
      bookings: [
        ...base.bookings,
        {
          ...base.bookings[0],
          id: 4,
          playerId: 13,
          status: 'PENDING' as const,
        },
      ],
    };

    const result = presentGame(pendingGame, 13);

    assert.equal(result.seatsTaken, 3);
    assert.equal(result.seatsFree, 7);
    assert.equal(result.canChat, false);
  });
  it('чат — только с активной бронью (FR-09), исключённый видит запрет (FR-20)', () => {
    assert.equal(presentGame(base, 11).canChat, true);
    assert.equal(presentGame(base, 12).canChat, false);
    assert.equal(presentGame(base, 12).isExcluded, true);
    assert.equal(presentGame(base, 99).canChat, false);
  });
  it('контакты организатора не попадают в ответ (NFR-07)', () => {
    const json = JSON.stringify(presentGame(base));
    assert.ok(!/phone|email/.test(json));
  });
});
