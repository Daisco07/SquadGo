import { Injectable } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { fail } from '../../common/errors.js';
import { dec, money } from '../../common/money.js';
import { SettingsService } from '../../common/settings/settings.service.js';
import { hours, venueDayRange } from '../../common/time.js';
import { PrismaService } from '../../database/prisma.service.js';
import { ACTIVE_BOOKING } from '../games/game.presenter.js';
import { VISIBLE_GAME } from '../games/games.service.js';
import { LifecycleService } from '../games/lifecycle.service.js';
import { QueueService } from '../../common/queue/queue.service.js';

export class VenueDto {
  @IsString() @MinLength(2) @MaxLength(100) name: string;
  @IsString() @MinLength(3) @MaxLength(200) address: string;
  @IsInt() districtId: number;
}

export class UpdateVenueDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(200) address?: string;
  @IsOptional() @IsInt() districtId?: number;
}

export class SlotDto {
  @IsDateString() startTime: string;
  @IsDateString() endTime: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(10_000_000) pricePerHour: number;
}

export class SlotsQuery {
  @IsOptional() @IsString() @MaxLength(50) city?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
  @IsOptional() @Type(() => Number) @IsInt() districtId?: number;
  @IsOptional() @Type(() => Number) @IsInt() days?: number;
}

const SLOT_MIN_MINUTES = 30;
const SLOT_MAX_HOURS = 12;

@Injectable()
export class VenuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: LifecycleService,
    private readonly settings: SettingsService,
    private readonly queue: QueueService,
  ) {}

  private presentVenue(v: { id: number; name: string; address: string; ownerId: number; district: { id: number; cityRu: string; cityKk: string; nameRu: string; nameKk: string } }) {
    return { id: v.id, name: v.name, address: v.address, ownerId: v.ownerId, district: v.district };
  }

  private async ownVenue(user: AuthUser, id: number) {
    const venue = await this.prisma.venue.findUnique({ where: { id }, include: { district: true } });
    if (!venue || venue.deletedAt) fail(404, 'VENUE_NOT_FOUND', 'Площадка не найдена');
    if (venue.ownerId !== user.id) fail(403, 'NOT_OWNER', 'Это чужая площадка');
    return venue;
  }

  /** S-06: создание площадки арендодателем — предусловие публикации часов. */
  async create(user: AuthUser, dto: VenueDto) {
    if (!(await this.prisma.district.findUnique({ where: { id: dto.districtId } }))) fail(400, 'DISTRICT_INVALID', 'Неизвестный район');
    const venue = await this.prisma.venue.create({ data: { ownerId: user.id, name: dto.name.trim(), address: dto.address.trim(), districtId: dto.districtId }, include: { district: true } });
    return this.presentVenue(venue);
  }

  async update(user: AuthUser, id: number, dto: UpdateVenueDto) {
    await this.ownVenue(user, id);
    const venue = await this.prisma.venue.update({ where: { id }, data: { name: dto.name?.trim(), address: dto.address?.trim(), districtId: dto.districtId }, include: { district: true } });
    return this.presentVenue(venue);
  }

  /** «Мои площадки»: число опубликованных и занятых часов на ближайшую неделю. */
  async mine(user: AuthUser) {
    const venues = await this.prisma.venue.findMany({ where: { ownerId: user.id, deletedAt: null }, include: { district: true }, orderBy: { id: 'asc' } });
    const now = new Date();
    const week = new Date(now.getTime() + hours(24 * 7));
    return Promise.all(
      venues.map(async (v) => {
        const [free, booked] = await Promise.all([
          this.prisma.venueSlot.count({ where: { venueId: v.id, status: 'PUBLISHED', startTime: { gt: now, lt: week } } }),
          this.prisma.venueSlot.count({ where: { venueId: v.id, status: 'BLOCKED', startTime: { gt: now, lt: week } } }),
        ]);
        return { ...this.presentVenue(v), freeSlots: free, bookedSlots: booked };
      }),
    );
  }

  /**
   * Public venue catalog.
   * Creation makes a venue visible; available hours are managed separately.
   * Archived venues are never listed.
   */
  async listPublic(query: SlotsQuery) {
    const venues = await this.prisma.venue.findMany({
      where: {
        deletedAt: null,
        districtId: query.districtId,
        district:
          !query.districtId && query.city
            ? { cityRu: query.city }
            : undefined,
      },
      include: { district: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return venues.map((venue) => this.presentVenue(venue));
  }
  async get(id: number) {
    const venue = await this.prisma.venue.findUnique({ where: { id }, include: { district: true } });
    if (!venue || venue.deletedAt) fail(404, 'VENUE_NOT_FOUND', 'Площадка не найдена');
    return this.presentVenue(venue);
  }

  /**
   * Удаление площадки арендодателем. Площадка уходит в архив: игры, бронирования и выплаты по ней остаются в истории.
   * Нельзя удалить, пока на площадке есть предстоящие игры с участниками — их сначала отменяют через «Отменить занятые часы» (FR-16).
   * Свободные опубликованные часы снимаются с публикации.
   */
  async remove(user: AuthUser, id: number) {
    await this.ownVenue(user, id);
    const now = new Date();
    const upcoming = await this.prisma.game.count({ where: { status: { in: ['OPEN', 'FULL'] }, venueSlot: { venueId: id, endTime: { gt: now } } } });
    if (upcoming) fail(409, 'VENUE_HAS_GAMES', 'На площадке есть предстоящие игры. Сначала отмените занятые часы');
    const [withdrawn] = await this.prisma.$transaction([
      this.prisma.venueSlot.updateMany({ where: { venueId: id, status: 'PUBLISHED', endTime: { gt: now } }, data: { status: 'WITHDRAWN' } }),
      this.prisma.venue.update({ where: { id }, data: { deletedAt: now } }),
    ]);
    return { success: true, withdrawnSlots: withdrawn.count };
  }

  /** Календарь площадки: владельцу — все часы с играми, остальным — только опубликованные. */
  async slots(id: number, query: SlotsQuery, viewer?: AuthUser) {
    const venue = await this.get(id);
    const owner = viewer?.id === venue.ownerId;
    const from = query.date ? venueDayRange(query.date).start : new Date();
    const to = new Date(from.getTime() + hours(24 * (query.days ?? (query.date ? 1 : 14))));
    const slots = await this.prisma.venueSlot.findMany({
      where: { venueId: id, startTime: { gte: from, lt: to }, status: owner ? undefined : 'PUBLISHED' },
      include: { games: { where: { status: { not: 'CANCELLED' } }, include: { bookings: { select: { status: true } }, sport: true } } },
      orderBy: { startTime: 'asc' },
    });
    return slots.map((s) => {
      const game = s.games[0];
      return {
        id: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
        pricePerHour: money(s.pricePerHour),
        status: s.status,
        game:
          owner && game
            ? {
                id: game.id,
                status: game.status,
                sport: { nameRu: game.sport.nameRu, nameKk: game.sport.nameKk },
                seatsTotal: game.seatsTotal,
                seatsTaken: game.bookings.filter((b) => (ACTIVE_BOOKING as readonly string[]).includes(b.status)).length,
                pricePerSeat: money(game.pricePerSeat),
              }
            : null,
      };
    });
  }

  /** UC-06: публикация свободных часов (FR-10). Пересечение с другими часами отклоняет база (FR-21). */
  async publish(user: AuthUser, venueId: number, dto: SlotDto) {
    await this.ownVenue(user, venueId);
    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);
    if (start.getTime() <= Date.now()) fail(400, 'SLOT_IN_PAST', 'Начало должно быть в будущем');
    const minutes = (end.getTime() - start.getTime()) / 60_000;
    if (minutes < SLOT_MIN_MINUTES) fail(400, 'SLOT_TOO_SHORT', `Интервал — не меньше ${SLOT_MIN_MINUTES} минут`);
    if (minutes > SLOT_MAX_HOURS * 60) fail(400, 'SLOT_TOO_LONG', `Интервал — не больше ${SLOT_MAX_HOURS} часов`);
    const slot = await this.prisma.venueSlot.create({ data: { venueId, startTime: start, endTime: end, pricePerHour: dec(dto.pricePerHour) } });
    return { id: slot.id, startTime: slot.startTime, endTime: slot.endTime, pricePerHour: money(slot.pricePerHour), status: slot.status };
  }

  /**
   * Д-05 (FR-22): свободные часы снимаются с публикации; занятые — отмена всей игры
   * с полным возвратом (Refund) или снятием заморозок (Void); событие видно в журнале площадки.
   */
  async withdraw(user: AuthUser, slotId: number) {
    const slot = await this.prisma.venueSlot.findUnique({ where: { id: slotId }, include: { venue: true, games: { where: { status: { not: 'CANCELLED' } } } } });
    if (!slot) fail(404, 'SLOT_NOT_FOUND', 'Часы не найдены');
    if (slot.venue.ownerId !== user.id) fail(403, 'NOT_OWNER', 'Это чужая площадка');
    if (slot.status === 'WITHDRAWN') fail(409, 'SLOT_WITHDRAWN', 'Часы уже сняты');
    const game = slot.games[0];
    if (game) {
      if (game.status === 'COMPLETED') fail(409, 'GAME_COMPLETED', 'Игра уже прошла');
      await this.lifecycle.cancel(game.id, 'landlord', user.id);
    } else {
      await this.prisma.venueSlot.update({ where: { id: slotId }, data: { status: 'WITHDRAWN' } });
    }
    return { success: true, cancelledGameId: game?.id ?? null };
  }

  /** UC-12: свободные часы для Организатора — с учётом правила «не позже чем за 4 часа» и срока холда. */
  async available(query: SlotsQuery) {
    const [minHours, maxHoldDays] = await Promise.all([this.settings.number('min_hours_before_start'), this.settings.number('max_hold_days')]);
    const earliest = new Date(Date.now() + hours(minHours));
    const latest = new Date(Date.now() + hours(maxHoldDays * 24));
    const range = query.date ? venueDayRange(query.date) : { start: earliest, end: latest };
    const slots = await this.prisma.venueSlot.findMany({
      where: {
        status: 'PUBLISHED',
        startTime: { gte: range.start > earliest ? range.start : earliest, lt: range.end < latest ? range.end : latest },
        venue: query.districtId ? { districtId: query.districtId } : query.city ? { district: { cityRu: query.city } } : undefined,
      },
      include: { venue: { include: { district: true } } },
      orderBy: { startTime: 'asc' },
      take: 200,
    });
    return slots.map((s) => ({
      id: s.id,
      startTime: s.startTime,
      endTime: s.endTime,
      pricePerHour: money(s.pricePerHour),
      rentTotal: money((money(s.pricePerHour) * (s.endTime.getTime() - s.startTime.getTime())) / 3_600_000),
      venue: this.presentVenue(s.venue),
    }));
  }

  /** История выплат арендодателя (FR-23). */
  async payouts(user: AuthUser) {
    const rows = await this.prisma.payout.findMany({
      where: { landlordId: user.id },
      include: { game: { include: { sport: true, venueSlot: { include: { venue: true } } } } },
      orderBy: { id: 'desc' },
      take: 100,
    });
    const pendingGames = await this.prisma.game.findMany({
      where: { status: { in: ['FULL', 'COMPLETED'] }, payout: null, venueSlot: { venue: { ownerId: user.id } }, ...VISIBLE_GAME },
      include: { sport: true, venueSlot: { include: { venue: true } }, bookings: { where: { status: 'PAID' }, select: { amount: true } } },
    });
    const percent = await this.settings.number('commission_percent');
    const present = (g: { id: number; sport: { nameRu: string; nameKk: string }; venueSlot: { startTime: Date; venue: { name: string } } }) => ({
      id: g.id,
      sport: { nameRu: g.sport.nameRu, nameKk: g.sport.nameKk },
      venue: g.venueSlot.venue.name,
      startTime: g.venueSlot.startTime,
    });
    return {
      commissionPercent: percent,
      payouts: rows.map((p) => ({
        id: p.id,
        status: p.status,
        grossAmount: money(p.grossAmount),
        commissionAmount: money(p.commissionAmount),
        payoutAmount: money(p.payoutAmount),
        paidAt: p.paidAt,
        game: present(p.game),
      })),
      upcoming: pendingGames.map((g) => {
        const gross = g.bookings.reduce((s, b) => s + money(b.amount), 0);
        const commission = Math.round(gross * percent) / 100;
        return { game: present(g), grossAmount: gross, commissionAmount: commission, payoutAmount: money(gross - commission) };
      }),
    };
  }

  /** После подключения реквизитов — повторить выплаты, которые ждали их. */
  async retryPendingPayouts(userId: number) {
    const pending = await this.prisma.payout.findMany({ where: { landlordId: userId, status: { in: ['PENDING', 'ERROR'] } } });
    for (const p of pending) await this.queue.add({ name: 'payout', gameId: p.gameId }, undefined, `-retry${Date.now()}`);
  }
}
