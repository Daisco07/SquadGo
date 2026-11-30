import { Injectable } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { fail } from '../../common/errors.js';
import { money } from '../../common/money.js';
import { presentPublicUser } from '../../common/presenters.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { SETTING_DEFAULTS, SettingsService, type SettingKey } from '../../common/settings/settings.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { gameInclude, presentGame } from '../games/game.presenter.js';
import { VISIBLE_GAME } from '../games/games.service.js';
import { LifecycleService } from '../games/lifecycle.service.js';
import { PaymentsService } from '../payments/payments.service.js';

export class ComplaintDto {
  @IsOptional() @IsInt() targetUserId?: number;
  @IsOptional() @IsInt() targetMessageId?: number;
  @IsOptional() @IsInt() targetGameId?: number;
  @IsString() @MinLength(5) @MaxLength(1000) reason: string;
}

export class ResolveDto {
  /** block — заблокировать пользователя; hide_message — скрыть сообщение; cancel_game — отменить игру; dismiss — отклонить. */
  @IsIn(['block', 'hide_message', 'cancel_game', 'dismiss']) action: 'block' | 'hide_message' | 'cancel_game' | 'dismiss';
}

export class AdminListQuery {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() @MaxLength(50) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) gameId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) bookingId?: number;
}

export class SettingDto {
  @IsString() @MinLength(1) @MaxLength(100) value: string;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: LifecycleService,
    private readonly payments: PaymentsService,
    private readonly settings: SettingsService,
    private readonly redis: RedisService,
  ) {}

  /** POST /complaints — жалоба на пользователя, сообщение чата или игру (Д-07, FR-27). */
  async complain(user: AuthUser, dto: ComplaintDto) {
    const targets = [dto.targetUserId, dto.targetMessageId, dto.targetGameId].filter((v) => v !== undefined);
    if (targets.length !== 1) fail(400, 'COMPLAINT_TARGET', 'Укажите ровно один объект жалобы');
    if (dto.targetUserId !== undefined) {
      if (dto.targetUserId === user.id) fail(400, 'COMPLAINT_SELF', 'Нельзя пожаловаться на себя');
      if (!(await this.prisma.user.findUnique({ where: { id: dto.targetUserId } }))) fail(404, 'NOT_FOUND', 'Пользователь не найден');
    }
    if (dto.targetMessageId !== undefined) {
      const m = await this.prisma.chatMessage.findUnique({ where: { id: dto.targetMessageId } });
      if (!m || m.isHidden) fail(404, 'NOT_FOUND', 'Сообщение не найдено');
    }
    if (dto.targetGameId !== undefined && !(await this.prisma.game.findUnique({ where: { id: dto.targetGameId } }))) fail(404, 'NOT_FOUND', 'Игра не найдена');
    const c = await this.prisma.complaint.create({ data: { authorId: user.id, reason: dto.reason.trim(), targetUserId: dto.targetUserId, targetMessageId: dto.targetMessageId, targetGameId: dto.targetGameId } });
    return { id: c.id, status: c.status };
  }

  async stats() {
    const [newComplaints, users, blocked, openGames, fullGames, operations] = await Promise.all([
      this.prisma.complaint.count({ where: { status: 'NEW' } }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isBlocked: true } }),
      this.prisma.game.count({ where: { status: 'OPEN' } }),
      this.prisma.game.count({ where: { status: 'FULL' } }),
      this.prisma.paymentOperation.count(),
    ]);
    return { newComplaints, users, blocked, openGames, fullGames, operations };
  }

  private complaintInclude = {
    author: { select: { id: true, name: true, photoUrl: true } },
    targetUser: { select: { id: true, name: true, photoUrl: true, isBlocked: true } },
    targetMessage: { include: { author: { select: { id: true, name: true, photoUrl: true, isBlocked: true } } } },
    targetGame: { include: gameInclude },
    resolvedBy: { select: { id: true, name: true } },
  } as const;

  private presentComplaint(c: Awaited<ReturnType<typeof this.loadComplaint>>) {
    return {
      id: c.id,
      status: c.status,
      reason: c.reason,
      createdAt: c.createdAt,
      author: presentPublicUser(c.author),
      targetType: c.targetUserId ? 'user' : c.targetMessageId ? 'message' : 'game',
      targetUser: c.targetUser ? { ...presentPublicUser(c.targetUser), isBlocked: c.targetUser.isBlocked } : null,
      targetMessage: c.targetMessage
        ? { id: c.targetMessage.id, text: c.targetMessage.text, gameId: c.targetMessage.gameId, isHidden: c.targetMessage.isHidden, sentAt: c.targetMessage.sentAt, author: { ...presentPublicUser(c.targetMessage.author), isBlocked: c.targetMessage.author.isBlocked } }
        : null,
      targetGame: c.targetGame ? presentGame(c.targetGame) : null,
      resolvedBy: c.resolvedBy,
    };
  }

  private async loadComplaint(id: number) {
    const c = await this.prisma.complaint.findUnique({ where: { id }, include: this.complaintInclude });
    if (!c) fail(404, 'NOT_FOUND', 'Жалоба не найдена');
    return c;
  }

  async complaints(query: AdminListQuery) {
    const status = query.status === 'RESOLVED' ? 'RESOLVED' : query.status === 'ALL' ? undefined : 'NEW';
    const rows = await this.prisma.complaint.findMany({ where: { status }, include: this.complaintInclude, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((c) => this.presentComplaint(c));
  }

  async complaint(id: number) {
    const c = await this.loadComplaint(id);
    const context = c.targetMessage
      ? await this.prisma.chatMessage.findMany({
          where: { gameId: c.targetMessage.gameId, sentAt: { lte: new Date(c.targetMessage.sentAt.getTime() + 600_000) } },
          include: { author: { select: { id: true, name: true, photoUrl: true } } },
          orderBy: { sentAt: 'desc' },
          take: 20,
        })
      : [];
    return { ...this.presentComplaint(c), context: context.reverse().map((m) => ({ id: m.id, text: m.text, isHidden: m.isHidden, sentAt: m.sentAt, author: presentPublicUser(m.author) })) };
  }

  /** Д-08: решение по жалобе. Результат модерации записывается в жалобу (resolved_by). */
  async resolve(admin: AuthUser, id: number, dto: ResolveDto) {
    const c = await this.loadComplaint(id);
    if (c.status === 'RESOLVED') fail(409, 'ALREADY_RESOLVED', 'Жалоба уже рассмотрена');
    if (dto.action === 'block') {
      const userId = c.targetUserId ?? c.targetMessage?.authorId ?? c.targetGame?.organizerId;
      if (!userId) fail(400, 'NO_USER', 'Не найден пользователь для блокировки');
      await this.block(admin, userId);
    }
    if (dto.action === 'hide_message') {
      if (!c.targetMessageId) fail(400, 'NOT_MESSAGE', 'Жалоба не на сообщение');
      await this.prisma.chatMessage.update({ where: { id: c.targetMessageId }, data: { isHidden: true } });
    }
    if (dto.action === 'cancel_game') {
      const gameId = c.targetGameId ?? c.targetMessage?.gameId;
      if (!gameId) fail(400, 'NO_GAME', 'Жалоба не связана с игрой');
      await this.cancelGame(admin, gameId);
    }
    await this.prisma.complaint.update({ where: { id }, data: { status: 'RESOLVED', resolvedById: admin.id } });
    return this.complaint(id);
  }

  /**
   * Блокировка (FR-28): вход, бронь и чат запрещены; активные заморозки снимаются (Void),
   * созданные им игры отменяются с возвратом участникам по правилам FR-16 или Void.
   */
  async block(admin: AuthUser, userId: number) {
    if (userId === admin.id) fail(400, 'BLOCK_SELF', 'Нельзя заблокировать себя');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) fail(404, 'NOT_FOUND', 'Пользователь не найден');
    if (user.role === 'ADMIN') fail(403, 'FORBIDDEN_ROLE', 'Администратора заблокировать нельзя');
    await this.prisma.user.update({ where: { id: userId }, data: { isBlocked: true } });

    // Отзываем все refresh-токены пользователя.
    const tokens = await this.redis.client.smembers(`rt:user:${userId}`);
    if (tokens.length) await this.redis.client.del(...tokens.map((t) => `rt:${t}`), `rt:user:${userId}`);

    const organized = await this.prisma.game.findMany({ where: { organizerId: userId, status: { in: ['OPEN', 'FULL'] } }, select: { id: true } });
    for (const g of organized) await this.lifecycle.cancel(g.id, 'admin', admin.id);

    const held = await this.prisma.booking.findMany({ where: { playerId: userId, status: 'HELD', game: { status: 'OPEN' } } });
    for (const b of held) await this.redis.withLock(`game:${b.gameId}`, () => this.lifecycle.releaseBooking(b.id, 'blocked'));
    return { success: true, cancelledGames: organized.length, releasedBookings: held.length };
  }

  async unblock(userId: number) {
    await this.prisma.user.update({ where: { id: userId }, data: { isBlocked: false } });
    return { success: true };
  }

  async users(query: AdminListQuery) {
    const q = query.q?.trim();
    const rows = await this.prisma.user.findMany({
      where: q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }, { email: { contains: q, mode: 'insensitive' } }] } : undefined,
      orderBy: { id: 'desc' },
      take: 100,
    });
    // Администратор видит контакты для поддержки; другим пользователям они не показываются (NFR-07).
    return rows.map((u) => ({ id: u.id, name: u.name, role: u.role, phone: u.phone, email: u.email, isBlocked: u.isBlocked, noShowCount: u.noShowCount, createdAt: u.createdAt }));
  }

  async games(query: AdminListQuery) {
    const status = ['OPEN', 'FULL', 'CANCELLED', 'COMPLETED'].includes(query.status ?? '') ? (query.status as 'OPEN') : undefined;
    const rows = await this.prisma.game.findMany({ where: { status, ...VISIBLE_GAME }, include: gameInclude, orderBy: { id: 'desc' }, take: 100 });
    return rows.map((g) => presentGame(g));
  }

  /** Отмена игры администратором (FR-28): до списания — Void, после — Refund (FR-16). */
  async cancelGame(admin: AuthUser, gameId: number) {
    const ok = await this.lifecycle.cancel(gameId, 'admin', admin.id);
    if (!ok) fail(409, 'GAME_NOT_ACTIVE', 'Игра уже отменена или завершена');
    return { success: true };
  }

  /** Журнал платёжных операций (NFR-10). */
  async operations(query: AdminListQuery) {
    if (query.gameId || query.bookingId) return this.payments.history({ gameId: query.gameId, bookingId: query.bookingId });
    const rows = await this.prisma.paymentOperation.findMany({ orderBy: { id: 'desc' }, take: 200 });
    return rows.map((r) => ({ ...r, amount: money(r.amount) }));
  }

  settingsList() {
    return this.settings.all();
  }

  async updateSetting(key: string, value: string) {
    if (!(key in SETTING_DEFAULTS)) fail(404, 'NOT_FOUND', 'Неизвестная настройка');
    if (!Number.isFinite(Number(value)) || Number(value) < 0) fail(400, 'SETTING_INVALID', 'Значение должно быть неотрицательным числом');
    await this.settings.set(key as SettingKey, value);
    return this.settings.all();
  }
}
