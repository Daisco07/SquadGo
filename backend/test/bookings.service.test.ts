import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { BookingsService } from '../src/modules/bookings/bookings.service.js';
import { createFakePrisma, inHours } from './fake-prisma.js';

const game = (overrides: Record<string, unknown> = {}) => ({
  id: 'g1',
  organizerId: 'org',
  venueId: 'v1',
  startAt: inHours(24),
  endAt: inHours(26),
  seatsTotal: 3,
  status: 'OPEN' as const,
  ...overrides,
});

function setup(seed: Parameters<typeof createFakePrisma>[0]) {
  const prisma = createFakePrisma(seed);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { prisma, service: new BookingsService(prisma as any) };
}

describe('BookingsService.book', () => {
  it('учитывает организатора: при 3 местах можно забронировать только 2', async () => {
    const { prisma, service } = setup({ games: [game()] });

    const first = await service.book('u1', 'g1');
    assert.equal(first.seatsTaken, 2);
    assert.equal(prisma.games.get('g1')!.status, 'OPEN');

    const second = await service.book('u2', 'g1');
    assert.equal(second.seatsTaken, 3);
    assert.equal(prisma.games.get('g1')!.status, 'FULL');

    await assert.rejects(service.book('u3', 'g1'), ConflictException);
  });

  it('не даёт организатору бронировать свою игру', async () => {
    const { service } = setup({ games: [game()] });
    await assert.rejects(service.book('org', 'g1'), BadRequestException);
  });

  it('не даёт забронировать дважды', async () => {
    const { service } = setup({ games: [game({ seatsTotal: 10 })] });
    await service.book('u1', 'g1');
    await assert.rejects(service.book('u1', 'g1'), ConflictException);
  });

  it('отклоняет начавшиеся и отменённые игры', async () => {
    const { service } = setup({
      games: [game({ id: 'past', startAt: inHours(-1) }), game({ id: 'cancelled', status: 'CANCELLED' })],
    });
    await assert.rejects(service.book('u1', 'past'), BadRequestException);
    await assert.rejects(service.book('u1', 'cancelled'), BadRequestException);
  });

  it('возвращает 404 для несуществующей игры', async () => {
    const { service } = setup({ games: [] });
    await assert.rejects(service.book('u1', 'missing'), NotFoundException);
  });

  it('повторно активирует отменённую бронь вместо создания новой', async () => {
    const { prisma, service } = setup({
      games: [game()],
      bookings: [{ id: 'old', gameId: 'g1', userId: 'u1', status: 'CANCELLED' }],
    });
    await service.book('u1', 'g1');
    assert.equal(prisma.bookings.length, 1);
    assert.equal(prisma.bookings[0].status, 'ACTIVE');
  });
});

describe('BookingsService.cancel', () => {
  it('отменяет бронь и открывает заполненную игру', async () => {
    const { prisma, service } = setup({
      games: [game({ seatsTotal: 2, status: 'FULL' })],
      bookings: [{ id: 'b1', gameId: 'g1', userId: 'u1', status: 'ACTIVE' }],
    });
    await service.cancel('u1', 'g1');
    assert.equal(prisma.bookings[0].status, 'CANCELLED');
    assert.equal(prisma.games.get('g1')!.status, 'OPEN');
  });

  it('не отменяет бронь после начала игры', async () => {
    const { service } = setup({
      games: [game({ startAt: inHours(-1) })],
      bookings: [{ id: 'b1', gameId: 'g1', userId: 'u1', status: 'ACTIVE' }],
    });
    await assert.rejects(service.cancel('u1', 'g1'), BadRequestException);
  });

  it('возвращает 404, если активной брони нет', async () => {
    const { service } = setup({ games: [game()] });
    await assert.rejects(service.cancel('u1', 'g1'), NotFoundException);
  });
});
