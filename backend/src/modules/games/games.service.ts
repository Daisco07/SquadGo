import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { gameIncludeFor, seatStatus, seatsTaken, toGameDto } from '../../common/games/game.presenter.js';
import { PrismaService } from '../../database/prisma.service.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { ListGamesDto } from './dto/list-games.dto.js';
import { UpdateGameDto } from './dto/update-game.dto.js';

@Injectable()
export class GamesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(filters: ListGamesDto, userId?: string) {
    const games = await this.prisma.game.findMany({
      where: {
        status: { in: ['OPEN', 'FULL'] },
        startAt: { gte: new Date() },
        ...(filters.sport ? { sport: { equals: filters.sport, mode: 'insensitive' } } : {}),
        ...(filters.level ? { level: { equals: filters.level, mode: 'insensitive' } } : {}),
        ...(filters.city || filters.district
          ? {
              venue: {
                ...(filters.city ? { city: { equals: filters.city, mode: 'insensitive' } } : {}),
                ...(filters.district ? { district: { equals: filters.district, mode: 'insensitive' } } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
      take: filters.limit,
      skip: filters.offset,
      include: gameIncludeFor(userId),
    });

    return games.map((game) => toGameDto(game, userId));
  }

  async get(id: string, userId?: string) {
    const game = await this.prisma.game.findUnique({
      where: { id },
      include: gameIncludeFor(userId),
    });

    if (!game) throw new NotFoundException('Game not found');
    return toGameDto(game, userId);
  }

  async create(userId: string, dto: CreateGameDto) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    validateGameTime(startAt, endAt);

    await this.assertVenueExists(dto.venueId);
    // Быстрая проверка ради понятного сообщения; гонку закрывает
    // ограничение Game_venue_no_overlap в базе (см. миграции).
    await this.assertVenueAvailable(dto.venueId, startAt, endAt);

    const game = await this.prisma.game.create({
      data: {
        organizerId: userId,
        venueId: dto.venueId,
        sport: dto.sport.trim(),
        title: dto.title.trim(),
        startAt,
        endAt,
        level: dto.level.trim(),
        pricePerSeat: dto.pricePerSeat,
        seatsTotal: dto.seatsTotal,
      },
      include: gameIncludeFor(userId),
    });

    return toGameDto(game, userId);
  }

  async update(userId: string, id: string, dto: UpdateGameDto) {
    const existing = await this.prisma.game.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Game not found');
    if (existing.organizerId !== userId) throw new ForbiddenException('Only the organizer can edit this game');
    if (existing.status === 'CANCELLED' || existing.status === 'COMPLETED') {
      throw new BadRequestException('This game can no longer be edited');
    }

    const venueId = dto.venueId ?? existing.venueId;
    const startAt = dto.startAt ? new Date(dto.startAt) : existing.startAt;
    const endAt = dto.endAt ? new Date(dto.endAt) : existing.endAt;
    validateGameTime(startAt, endAt);

    let status: 'OPEN' | 'FULL' | undefined;
    if (dto.seatsTotal !== undefined) {
      const activeBookings = await this.prisma.booking.count({
        where: { gameId: id, status: 'ACTIVE' },
      });
      if (dto.seatsTotal < seatsTaken(activeBookings)) {
        throw new BadRequestException('seatsTotal cannot be lower than current participants');
      }
      status = seatStatus(activeBookings, dto.seatsTotal);
    }

    await this.assertVenueExists(venueId);
    await this.assertVenueAvailable(venueId, startAt, endAt, id);

    const game = await this.prisma.game.update({
      where: { id },
      data: {
        venueId: dto.venueId,
        sport: dto.sport?.trim(),
        title: dto.title?.trim(),
        startAt: dto.startAt ? startAt : undefined,
        endAt: dto.endAt ? endAt : undefined,
        level: dto.level?.trim(),
        pricePerSeat: dto.pricePerSeat,
        seatsTotal: dto.seatsTotal,
        status,
      },
      include: gameIncludeFor(userId),
    });

    return toGameDto(game, userId);
  }

  async cancel(userId: string, id: string) {
    const game = await this.prisma.game.findUnique({ where: { id } });
    if (!game) throw new NotFoundException('Game not found');
    if (game.organizerId !== userId) throw new ForbiddenException('Only the organizer can cancel this game');
    if (game.status === 'CANCELLED' || game.status === 'COMPLETED') {
      throw new BadRequestException('This game can no longer be cancelled');
    }
    if (game.startAt <= new Date()) {
      throw new BadRequestException('Game cannot be cancelled after it starts');
    }

    await this.prisma.$transaction([
      this.prisma.game.update({ where: { id }, data: { status: 'CANCELLED' } }),
      this.prisma.booking.updateMany({
        where: { gameId: id, status: 'ACTIVE' },
        data: { status: 'CANCELLED' },
      }),
    ]);

    return { success: true };
  }

  async organizedBy(userId: string) {
    const games = await this.prisma.game.findMany({
      where: { organizerId: userId },
      orderBy: { startAt: 'asc' },
      include: gameIncludeFor(userId),
    });
    return games.map((game) => toGameDto(game, userId));
  }

  private async assertVenueExists(venueId: string) {
    const venue = await this.prisma.venue.findUnique({ where: { id: venueId } });
    if (!venue) throw new NotFoundException('Venue not found');
  }

  private async assertVenueAvailable(venueId: string, startAt: Date, endAt: Date, excludeGameId?: string) {
    const collision = await this.prisma.game.findFirst({
      where: {
        venueId,
        status: { not: 'CANCELLED' },
        ...(excludeGameId ? { id: { not: excludeGameId } } : {}),
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
    });

    if (collision) {
      throw new ConflictException('Venue is already occupied at this time');
    }
  }
}

export function validateGameTime(startAt: Date, endAt: Date, now = new Date()) {
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    throw new BadRequestException('Invalid game date');
  }
  if (endAt <= startAt) {
    throw new BadRequestException('endAt must be after startAt');
  }
  if (startAt <= now) {
    throw new BadRequestException('Game must start in the future');
  }
}
