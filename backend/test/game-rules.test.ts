import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, HttpStatus } from '@nestjs/common';
import { seatStatus, seatsTaken, toGameDto } from '../src/common/games/game.presenter.js';
import { isExclusionViolation, mapPrismaError } from '../src/common/filters/prisma-exception.filter.js';
import { validateGameTime } from '../src/modules/games/games.service.js';
import { inHours } from './fake-prisma.js';

describe('game.presenter', () => {
  it('считает организатора занятым местом', () => {
    assert.equal(seatsTaken(0), 1);
    assert.equal(seatsTaken(4), 5);
  });

  it('seatStatus переключает OPEN/FULL с учётом организатора', () => {
    assert.equal(seatStatus(8, 10), 'OPEN');
    assert.equal(seatStatus(9, 10), 'FULL');
  });

  it('toGameDto выставляет флаги текущего пользователя', () => {
    const base = {
      id: 'g1',
      organizerId: 'org',
      sport: 'Футбол',
      title: 'Игра',
      startAt: inHours(1),
      endAt: inHours(2),
      level: 'Любитель',
      pricePerSeat: 1000,
      seatsTotal: 10,
      status: 'OPEN',
      createdAt: new Date(),
      updatedAt: new Date(),
      venue: { id: 'v1', name: 'Арена', city: 'Алматы', district: 'Центр', address: 'ул. 1' },
      organizer: { id: 'org', firstName: 'Арман', lastName: null },
      bookings: [{ id: 'b1', userId: 'u1' }],
      favorites: [{ id: 'f1' }],
    };

    const forPlayer = toGameDto(base, 'u1');
    assert.equal(forPlayer.seatsTaken, 2);
    assert.equal(forPlayer.isBooked, true);
    assert.equal(forPlayer.isOrganizer, false);
    assert.equal(forPlayer.favorite, true);

    const anonymous = toGameDto({ ...base, favorites: [] });
    assert.equal(anonymous.isBooked, false);
    assert.equal(anonymous.favorite, false);

    assert.equal(toGameDto(base, 'org').isOrganizer, true);
  });
});

describe('validateGameTime', () => {
  it('принимает корректный интервал в будущем', () => {
    assert.doesNotThrow(() => validateGameTime(inHours(1), inHours(2)));
  });

  it('отклоняет конец раньше начала, прошлое и невалидные даты', () => {
    assert.throws(() => validateGameTime(inHours(2), inHours(1)), BadRequestException);
    assert.throws(() => validateGameTime(inHours(-2), inHours(-1)), BadRequestException);
    assert.throws(() => validateGameTime(new Date('nope'), inHours(1)), BadRequestException);
  });
});

describe('PrismaExceptionFilter mapping', () => {
  it('распознаёт нарушение EXCLUDE-ограничения в цепочке cause', () => {
    const error = new Error('Query failed', { cause: { originalCode: '23P01' } });
    assert.equal(isExclusionViolation(error), true);
    assert.equal(mapPrismaError(error)?.status, HttpStatus.CONFLICT);
  });

  it('не трогает посторонние ошибки', () => {
    assert.equal(mapPrismaError(new Error('boom')), null);
  });
});
