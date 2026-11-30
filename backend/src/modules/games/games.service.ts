import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { fail } from '../../common/errors.js';
import { dec, money } from '../../common/money.js';
import { presentPublicUser } from '../../common/presenters.js';
import { QueueService } from '../../common/queue/queue.service.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { SettingsService } from '../../common/settings/settings.service.js';
import { hours, venueDayRange } from '../../common/time.js';
import { PrismaService } from '../../database/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { UsersService } from '../users/users.service.js';
import { ACTIVE_BOOKING, gameInclude, presentGame } from './game.presenter.js';
import type { AttendanceDto, CreateGameDto, ListGamesDto, RateDto } from './games.dto.js';
import { LifecycleService } from './lifecycle.service.js';

/** Игра, созданная без успешной заморозки Организатора, скрыта отовсюду (диаграмма 05: «игра не создаётся»). */
export const HIDDEN_REASON = 'hold_failed';
/** Условие «игра видима». NULL нужно учитывать явно: в SQL NOT (NULL = 'x') — не истина, и такие игры терялись. */
export const VISIBLE_GAME = { OR: [{ cancelReason: null }, { cancelReason: { not: HIDDEN_REASON } }] } satisfies Prisma.GameWhereInput;

/** Проверки времени при создании игры (FR-17): не раньше чем за N часов и не позже срока холда. */
export function validateStart(start: Date, now: Date, minHours: number, maxHoldDays: number) {
  if (start.getTime() < now.getTime() + hours(minHours)) return 'TOO_SOON';
  if (start.getTime() > now.getTime() + hours(maxHoldDays * 24)) return 'TOO_LATE';
  return null;
}

@Injectable()
export class GamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
    private readonly settings: SettingsService,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
    private readonly lifecycle: LifecycleService,
    private readonly users: UsersService,
  ) {}

  async findOrFail(id: number) {
    const game = await this.prisma.game.findUnique({ where: { id }, include: gameInclude });
    if (!game || game.cancelReason === HIDDEN_REASON) fail(404, 'GAME_NOT_FOUND', 'Игра не найдена');
    return game;
  }

  /** GET /matches — лента: только «Сбор открыт», будущие игры, фильтры (UC-02, FR-04, NFR-01). */
  async list(filters: ListGamesDto, viewer?: AuthUser) {
    const slot: Prisma.VenueSlotWhereInput = { startTime: { gt: new Date() } };
    if (filters.date) {
      const { start, end } = venueDayRange(filters.date);
      slot.startTime = { gt: new Date() < start ? start : new Date(), lt: end };
    }
    if (filters.districtId) slot.venue = { districtId: filters.districtId };
    else if (filters.city) slot.venue = { district: { cityRu: filters.city } };
    const where: Prisma.GameWhereInput = {
      status: 'OPEN',
      sportId: filters.sportId,
      venueSlot: slot,
      pricePerSeat: { gte: filters.priceMin !== undefined ? dec(filters.priceMin) : undefined, lte: filters.priceMax !== undefined ? dec(filters.priceMax) : undefined },
    };
    const games = await this.prisma.game.findMany({
      where,
      include: gameInclude,
      orderBy: { venueSlot: { startTime: 'asc' } },
      take: filters.limit ?? 50,
      skip: filters.offset ?? 0,
    });
    const ratings = await this.users.ratingsOf([...new Set(games.map((g) => g.organizerId))]);
    return games.map((g) => presentGame(g, viewer?.id, ratings.get(g.organizerId) ?? null));
  }

  async get(id: number, viewer?: AuthUser) {
    const game = await this.findOrFail(id);
    return presentGame(game, viewer?.id, await this.users.ratingOf(game.organizerId));
  }

  /** Участники: имя, фото, рейтинг (NFR-07). Статус брони видят только сами участники игры. */
  async participants(id: number, viewer?: AuthUser) {
    const game = await this.findOrFail(id);
    const active = await this.prisma.booking.findMany({
      where: { gameId: id, status: { in: [...ACTIVE_BOOKING] } },
      include: { player: { select: { id: true, name: true, photoUrl: true } } },
      orderBy: { id: 'asc' },
    });
    const ratings = await this.users.ratingsOf(active.map((b) => b.playerId));
    const insider = viewer && game.bookings.some((b) => b.playerId === viewer.id);
    return active.map((b) => ({
      ...presentPublicUser(b.player, ratings.get(b.playerId) ?? null),
      isOrganizer: b.playerId === game.organizerId,
      bookingStatus: insider ? b.status : undefined,
      attended: insider ? b.attended : undefined,
    }));
  }

  /** «Мои игры»: брони игрока и созданные им игры, предстоящие и история. */
  async mine(user: AuthUser) {
    const games = await this.prisma.game.findMany({
      where: { bookings: { some: { playerId: user.id } }, ...VISIBLE_GAME },
      include: gameInclude,
      orderBy: { venueSlot: { startTime: 'desc' } },
      take: 100,
    });
    return games.map((g) => presentGame(g, user.id));
  }

  /** POST /matches — создание игры с обязательной заморозкой места Организатора (UC-03, FR-18). */
  async create(user: AuthUser, dto: CreateGameDto) {
    if (user.role !== 'PLAYER') fail(403, 'FORBIDDEN_ROLE', 'Создавать игры может только игрок');
    const minPlayers = dto.minPlayers ?? dto.seatsTotal;
    if (minPlayers > dto.seatsTotal) fail(400, 'MIN_GT_SEATS', 'Минимальный состав не может быть больше числа мест');
    const sport = await this.prisma.sport.findUnique({ where: { id: dto.sportId } });
    if (!sport) fail(400, 'SPORT_INVALID', 'Неизвестный вид спорта');
    const card = await this.prisma.paymentCard.findFirst({ where: { userId: user.id, isActive: true }, orderBy: { createdAt: 'desc' } });
    if (!card) fail(409, 'CARD_REQUIRED', 'Привяжите карту, чтобы занять место Организатора');

    const [minHours, maxHoldDays, deadlineHours] = await Promise.all([
      this.settings.number('min_hours_before_start'),
      this.settings.number('max_hold_days'),
      this.settings.number('deadline_hours'),
    ]);

    const result = await this.redis.withLock(`slot:${dto.venueSlotId}`, async () => {
      const slot = await this.prisma.venueSlot.findUnique({ where: { id: dto.venueSlotId } });
      if (!slot || slot.status === 'WITHDRAWN') fail(409, 'SLOT_UNAVAILABLE', 'Часы сняты с публикации');
      if (slot.status === 'BLOCKED') fail(409, 'SLOT_TAKEN', 'Эти часы уже заняты другой игрой');
      const timeError = validateStart(slot.startTime, new Date(), minHours, maxHoldDays);
      if (timeError === 'TOO_SOON') fail(400, 'TOO_SOON', `Создать игру можно не позже чем за ${minHours} ч до начала`);
      if (timeError === 'TOO_LATE') fail(400, 'TOO_LATE', `Дата позже допустимого срока заморозки (${maxHoldDays} дн.)`);

      // Резерв часов и запись игры; бронь Организатора подтверждается только после успешного Hold.
      const { game, booking } = await this.prisma.$transaction(async (tx) => {
        const game = await tx.game.create({
          data: { organizerId: user.id, venueSlotId: slot.id, sportId: sport.id, seatsTotal: dto.seatsTotal, minPlayers, pricePerSeat: dec(dto.pricePerSeat) },
        });
        const booking = await tx.booking.create({
          data: { gameId: game.id, playerId: user.id, cardId: card.id, amount: dec(dto.pricePerSeat), status: 'CANCELLED' },
        });
        await tx.venueSlot.update({ where: { id: slot.id }, data: { status: 'BLOCKED' } });
        return { game, booking };
      });

      const hold = await this.payments.hold(booking.id, card.cardToken, dto.pricePerSeat, 1);
      if (!hold.ok) {
        await this.prisma.$transaction([
          this.prisma.booking.update({ where: { id: booking.id }, data: { cancelReason: 'hold_invalid' } }),
          this.prisma.game.update({ where: { id: game.id }, data: { status: 'CANCELLED', cancelReason: HIDDEN_REASON } }),
          this.prisma.venueSlot.update({ where: { id: slot.id }, data: { status: 'PUBLISHED' } }),
        ]);
        if (hold.code === 'insufficient_funds') fail(402, 'INSUFFICIENT_FUNDS', 'Недостаточно средств. Привяжите другую карту');
        fail(402, 'PAYMENT_DECLINED', hold.message ?? 'Платёж отклонён');
      }
      await this.prisma.booking.update({ where: { id: booking.id }, data: { status: 'HELD', holdRef: hold.ref } });
      return { gameId: game.id, slot };
    });

    // Таймер за 3 часа до старта и завершение по окончании аренды — задания воркера.
    await this.queue.add({ name: 'deadline', gameId: result.gameId }, new Date(result.slot.startTime.getTime() - hours(deadlineHours)));
    await this.queue.add({ name: 'complete', gameId: result.gameId }, result.slot.endTime);
    return this.get(result.gameId, user);
  }

  private async organizerGame(user: AuthUser, id: number) {
    const game = await this.findOrFail(id);
    if (game.organizerId !== user.id) fail(403, 'NOT_ORGANIZER', 'Это может сделать только Организатор игры');
    return game;
  }

  /** Отмена игры Организатором — только пока «Сбор открыт» (Д-03, FR-19). */
  async cancelByOrganizer(user: AuthUser, id: number) {
    const game = await this.organizerGame(user, id);
    if (game.status !== 'OPEN') fail(409, 'GAME_NOT_OPEN', 'После набора состава отменить игру может только площадка или администратор');
    await this.lifecycle.cancel(id, 'organizer', user.id);
    return this.get(id, user);
  }

  /** Исключить участника (Д-02, FR-20): заморозка снимается, повторная бронь этой игры запрещена. */
  async kick(user: AuthUser, id: number, playerId: number) {
    await this.organizerGame(user, id);
    if (playerId === user.id) fail(400, 'CANNOT_KICK_SELF', 'Организатор не может исключить себя — отмените игру');
    await this.redis.withLock(`game:${id}`, async () => {
      const game = await this.prisma.game.findUniqueOrThrow({ where: { id } });
      if (game.status !== 'OPEN') fail(409, 'GAME_NOT_OPEN', 'Состав уже набран');
      const booking = await this.prisma.booking.findUnique({ where: { gameId_playerId: { gameId: id, playerId } } });
      if (!booking || booking.status !== 'HELD') fail(404, 'BOOKING_NOT_FOUND', 'Бронь не найдена или уже отменена');
      await this.lifecycle.releaseBooking(booking.id, 'excluded');
    });
    await this.notifications.notify([playerId], 'player_excluded', id);
    return this.participants(id, user);
  }

  private async withinWindow(game: { status: string; venueSlot: { endTime: Date } }) {
    if (game.status !== 'COMPLETED') fail(409, 'GAME_NOT_COMPLETED', 'Игра ещё не завершена');
    const windowHours = await this.settings.number('rating_window_hours');
    if (Date.now() > game.venueSlot.endTime.getTime() + hours(windowHours)) fail(409, 'WINDOW_CLOSED', `Прошло больше ${windowHours} часов после игры`);
  }

  /** Отметка явки (Д-04, FR-24): меняет только профиль игрока, деньги не трогает. */
  async attendance(user: AuthUser, id: number, dto: AttendanceDto) {
    const game = await this.organizerGame(user, id);
    await this.withinWindow(game);
    for (const item of dto.items) {
      if (item.playerId === user.id) continue;
      const booking = await this.prisma.booking.findUnique({ where: { gameId_playerId: { gameId: id, playerId: item.playerId } } });
      if (!booking || booking.status !== 'PAID') continue;
      // Счётчик неявок меняется только при смене отметки — без повторного начисления.
      const delta = item.attended === booking.attended ? 0 : !item.attended ? 1 : booking.attended === false ? -1 : 0;
      await this.prisma.$transaction([
        this.prisma.booking.update({ where: { id: booking.id }, data: { attended: item.attended } }),
        ...(delta ? [this.prisma.user.update({ where: { id: item.playerId }, data: { noShowCount: { increment: delta } } })] : []),
      ]);
    }
    return this.participants(id, user);
  }

  /** Оценка участника (UC-07, FR-11, FR-26). */
  async rate(user: AuthUser, id: number, dto: RateDto) {
    const game = await this.findOrFail(id);
    await this.withinWindow(game);
    if (dto.ratedId === user.id) fail(400, 'RATE_SELF', 'Нельзя оценить себя');
    const paid = new Set(game.bookings.filter((b) => b.status === 'PAID').map((b) => b.playerId));
    if (!paid.has(user.id)) fail(403, 'NOT_PAID_PARTICIPANT', 'Оценивать могут только участники с оплаченным местом');
    if (!paid.has(dto.ratedId)) fail(400, 'RATED_NOT_PARTICIPANT', 'Этот игрок не участвовал в игре');
    await this.prisma.rating.create({ data: { gameId: id, raterId: user.id, ratedId: dto.ratedId, score: dto.score } });
    return this.ratingCandidates(user, id);
  }

  async ratingCandidates(user: AuthUser, id: number) {
    const game = await this.findOrFail(id);
    const paid = await this.prisma.booking.findMany({
      where: { gameId: id, status: 'PAID', playerId: { not: user.id } },
      include: { player: { select: { id: true, name: true, photoUrl: true } } },
    });
    const mine = await this.prisma.rating.findMany({ where: { gameId: id, raterId: user.id } });
    const windowHours = await this.settings.number('rating_window_hours');
    return {
      gameStatus: game.status,
      windowEndsAt: new Date(game.venueSlot.endTime.getTime() + hours(windowHours)),
      players: paid.map((b) => ({ ...presentPublicUser(b.player), myScore: mine.find((r) => r.ratedId === b.playerId)?.score ?? null })),
    };
  }

  /** История операций по своей брони (NFR-10): игрок видит путь своих денег. */
  async myOperations(user: AuthUser, id: number) {
    const booking = await this.prisma.booking.findUnique({ where: { gameId_playerId: { gameId: id, playerId: user.id } } });
    if (!booking) return [];
    return (await this.payments.history({ bookingId: booking.id })).map((op) => ({ type: op.type, status: op.status, amount: op.amount, createdAt: op.createdAt }));
  }

  /** Сводка для экранов результата брони: сколько списано / возвращено. */
  async bookingAmount(id: number, userId: number) {
    const b = await this.prisma.booking.findUnique({ where: { gameId_playerId: { gameId: id, playerId: userId } } });
    return b ? money(b.amount) : null;
  }
}
