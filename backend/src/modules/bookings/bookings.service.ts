import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { gameIncludeFor, seatStatus, seatsTaken, toGameDto } from '../../common/games/game.presenter.js';
import { PrismaService } from '../../database/prisma.service.js';

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async book(userId: string, gameId: string) {
    return this.prisma.$transaction(async (tx) => {
      // Блокируем строку игры, чтобы параллельные брони не превысили лимит мест.
      await tx.$queryRaw`SELECT "id" FROM "Game" WHERE "id" = ${gameId} FOR UPDATE`;

      const game = await tx.game.findUnique({ where: { id: gameId } });
      if (!game) throw new NotFoundException('Game not found');
      if (game.status === 'CANCELLED' || game.status === 'COMPLETED') {
        throw new BadRequestException('This game is not available for booking');
      }
      if (game.startAt <= new Date()) {
        throw new BadRequestException('This game has already started');
      }
      if (game.organizerId === userId) {
        throw new BadRequestException('Organizer is already part of the game');
      }

      const existing = await tx.booking.findUnique({
        where: { gameId_userId: { gameId, userId } },
      });
      if (existing?.status === 'ACTIVE') {
        throw new ConflictException('You already booked this game');
      }

      const activeCount = await tx.booking.count({
        where: { gameId, status: 'ACTIVE' },
      });
      if (seatsTaken(activeCount) >= game.seatsTotal) {
        throw new ConflictException('No seats left');
      }

      const booking = existing
        ? await tx.booking.update({ where: { id: existing.id }, data: { status: 'ACTIVE' } })
        : await tx.booking.create({ data: { gameId, userId } });

      const status = seatStatus(activeCount + 1, game.seatsTotal);
      if (status !== game.status) {
        await tx.game.update({ where: { id: gameId }, data: { status } });
      }

      return { ...booking, seatsTaken: seatsTaken(activeCount + 1), seatsTotal: game.seatsTotal };
    });
  }

  async cancel(userId: string, gameId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Game" WHERE "id" = ${gameId} FOR UPDATE`;

      const booking = await tx.booking.findUnique({
        where: { gameId_userId: { gameId, userId } },
      });
      if (!booking || booking.status !== 'ACTIVE') {
        throw new NotFoundException('Active booking not found');
      }

      const game = await tx.game.findUnique({ where: { id: gameId } });
      if (!game) throw new NotFoundException('Game not found');
      if (game.startAt <= new Date()) {
        throw new BadRequestException('Booking cannot be cancelled after the game starts');
      }

      await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'CANCELLED' },
      });

      if (game.status === 'FULL') {
        await tx.game.update({ where: { id: gameId }, data: { status: 'OPEN' } });
      }

      return { success: true };
    });
  }

  async myGames(userId: string) {
    const bookings = await this.prisma.booking.findMany({
      where: { userId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: {
        game: { include: gameIncludeFor(userId) },
      },
    });

    return bookings.map(({ game, ...booking }) => ({
      booking,
      game: toGameDto(game, userId),
    }));
  }
}
