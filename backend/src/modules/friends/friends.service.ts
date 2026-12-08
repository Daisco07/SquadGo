import { Injectable } from '@nestjs/common';
import { fail } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { UsersService } from '../users/users.service.js';
import {
  canonicalFriendshipPair,
  friendshipState,
} from './friends-policy.js';

@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  private pair(me: number, other: number) {
    if (me === other) {
      fail(400, 'FRIEND_SELF', 'Нельзя добавить самого себя');
    }
    if (!Number.isSafeInteger(other) || other < 1) {
      fail(400, 'FRIEND_USER_INVALID', 'Некорректный ID игрока');
    }
    return canonicalFriendshipPair(me, other);
  }

  private relation(me: number, other: number) {
    const pair = this.pair(me, other);
    return this.prisma.friendship.findUnique({
      where: { lowId_highId: pair },
    });
  }

  async list(me: number) {
    const rows = await this.prisma.friendship.findMany({
      where: { OR: [{ lowId: me }, { highId: me }] },
      include: {
        low: { select: { id: true, name: true, photoUrl: true } },
        high: { select: { id: true, name: true, photoUrl: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });

    const otherIds = rows.map((r) => r.lowId === me ? r.highId : r.lowId);
    const ratings = await this.users.ratingsOf(otherIds);

    const entries = rows.map((r) => {
      const other = r.lowId === me ? r.high : r.low;
      return {
        relationId: r.id,
        status: friendshipState(r, me),
        createdAt: r.createdAt,
        user: {
          id: other.id,
          name: other.name,
          photoUrl: other.photoUrl,
          rating: ratings.get(other.id) ?? null,
        },
      };
    });

    return {
      friends: entries.filter((r) => r.status === 'ACCEPTED'),
      incoming: entries.filter((r) => r.status === 'PENDING_IN'),
      outgoing: entries.filter((r) => r.status === 'PENDING_OUT'),
    };
  }

  async status(me: number, other: number) {
    const relation = await this.relation(me, other);
    return { status: friendshipState(relation, me) };
  }

  async request(me: number, other: number) {
    const pair = this.pair(me, other);

    const [sender, target] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: me },
        select: { role: true, isBlocked: true },
      }),
      this.prisma.user.findUnique({
        where: { id: other },
        select: { role: true, isBlocked: true },
      }),
    ]);

    if (!target) {
      fail(404, 'FRIEND_USER_NOT_FOUND', 'Игрок не найден');
    }

    if (
      !sender ||
      sender.role !== 'PLAYER' ||
      sender.isBlocked ||
      target.role !== 'PLAYER' ||
      target.isBlocked
    ) {
      fail(403, 'FRIEND_NOT_ALLOWED', 'Дружба доступна активным игрокам');
    }

    // Only players who both paid for the same completed game
    // can initiate a friendship request.
    const sharedGame = await this.prisma.booking.findFirst({
      where: {
        playerId: me,
        status: 'PAID',
        game: {
          status: 'COMPLETED',
          bookings: {
            some: { playerId: other, status: 'PAID' },
          },
        },
      },
      select: { id: true },
    });

    if (!sharedGame) {
      fail(
        403,
        'FRIEND_SHARED_GAME_REQUIRED',
        'Добавлять в друзья можно после совместной завершённой игры',
      );
    }

    const existing = await this.relation(me, other);
    if (existing) {
      if (existing.status === 'ACCEPTED') {
        return { status: 'ACCEPTED' as const };
      }
      if (existing.requesterId === me) {
        return { status: 'PENDING_OUT' as const };
      }
      fail(
        409,
        'FRIEND_INCOMING_EXISTS',
        'У вас уже есть входящая заявка от этого игрока',
      );
    }

    try {
      await this.prisma.friendship.create({
        data: {
          ...pair,
          requesterId: me,
          status: 'PENDING',
        },
      });
    } catch (error) {
      // Concurrent requests may hit the canonical unique pair constraint.
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const current = await this.relation(me, other);
        if (current?.status === 'ACCEPTED') {
          return { status: 'ACCEPTED' as const };
        }
        if (current?.requesterId === me) {
          return { status: 'PENDING_OUT' as const };
        }
        fail(409, 'FRIEND_INCOMING_EXISTS', 'Уже есть входящая заявка');
      }
      throw error;
    }

    await this.notifications.notify([other], 'friend_request_received');
    return { status: 'PENDING_OUT' as const };
  }

  async accept(me: number, other: number) {
    const relation = await this.relation(me, other);

    if (!relation) {
      fail(404, 'FRIEND_REQUEST_NOT_FOUND', 'Заявка не найдена');
    }

    if (relation.status === 'ACCEPTED') {
      return { status: 'ACCEPTED' as const };
    }

    if (relation.requesterId === me) {
      fail(
        403,
        'FRIEND_CANNOT_ACCEPT_OWN',
        'Нельзя принять собственную заявку',
      );
    }

    const updated = await this.prisma.friendship.updateMany({
      where: {
        id: relation.id,
        status: 'PENDING',
        requesterId: { not: me },
      },
      data: { status: 'ACCEPTED' },
    });

    if (updated.count !== 1) {
      fail(409, 'FRIEND_REQUEST_CHANGED', 'Состояние заявки изменилось');
    }

    await this.notifications.notify(
      [relation.requesterId],
      'friend_request_accepted',
    );

    return { status: 'ACCEPTED' as const };
  }

  /**
   * Invite an accepted friend to an OPEN match.
   * Never reserves a seat or charges the invited player.
   */
  async invite(me: number, gameId: number, other: number) {
    this.pair(me, other);

    const [sender, target, friendship, game] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: me },
        select: { role: true, isBlocked: true },
      }),
      this.prisma.user.findUnique({
        where: { id: other },
        select: { role: true, isBlocked: true },
      }),
      this.relation(me, other),
      this.prisma.game.findUnique({
        where: { id: gameId },
        include: {
          venueSlot: {
            select: { startTime: true },
          },
          bookings: {
            select: { playerId: true, status: true },
          },
        },
      }),
    ]);

    if (
      !sender ||
      !target ||
      sender.role !== 'PLAYER' ||
      target.role !== 'PLAYER' ||
      sender.isBlocked ||
      target.isBlocked
    ) {
      fail(403, 'FRIEND_INVITE_FORBIDDEN', 'Приглашение недоступно');
    }

    if (!friendship || friendship.status !== 'ACCEPTED') {
      fail(403, 'FRIEND_REQUIRED', 'Приглашать можно только друзей');
    }

    if (
      !game ||
      game.status !== 'OPEN' ||
      game.venueSlot.startTime.getTime() <= Date.now()
    ) {
      fail(409, 'FRIEND_GAME_CLOSED', 'Игра уже закрыта');
    }

    const active = game.bookings.filter(
      (b) =>
        b.status === 'PENDING' ||
        b.status === 'HELD' ||
        b.status === 'PAID',
    );

    const inviterBooked = active.some(
      (b) =>
        b.playerId === me &&
        (b.status === 'HELD' || b.status === 'PAID'),
    );

    if (!inviterBooked) {
      fail(403, 'FRIEND_NOT_IN_GAME', 'Вы должны участвовать в игре');
    }

    if (active.some((b) => b.playerId === other)) {
      fail(409, 'FRIEND_ALREADY_JOINED', 'Друг уже участвует в игре');
    }

    if (active.length >= game.seatsTotal) {
      fail(409, 'FRIEND_GAME_FULL', 'Свободных мест больше нет');
    }

    const existing = await this.prisma.notification.findFirst({
      where: {
        userId: other,
        gameId,
        type: 'friend_game_invite',
      },
      select: { id: true },
    });

    if (existing) {
      return { status: 'ALREADY_INVITED' as const };
    }

    try {
      await this.notifications.notify(
        [other],
        'friend_game_invite',
        gameId,
      );
    } catch (error) {
      // The FRIENDS-01A partial unique index makes concurrent
      // invitations to the same game idempotent.
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        return { status: 'ALREADY_INVITED' as const };
      }
      throw error;
    }

    return { status: 'SENT' as const };
  }

  async remove(me: number, other: number) {
    const pair = this.pair(me, other);

    // Only an actual member of the canonical pair can remove it.
    const deleted = await this.prisma.friendship.deleteMany({
      where: pair,
    });

    return { removed: deleted.count > 0 };
  }
}