import { Injectable } from '@nestjs/common';
import { fail } from '../../common/errors.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * Чат игры (UC-05, FR-09): писать и читать могут только участники с бронью «Заморожен» или «Оплачен».
 * Права проверяются при каждом чтении и каждой отправке.
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async assertAccess(gameId: number, userId: number) {
    const [user, booking] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { isBlocked: true } }),
      this.prisma.booking.findUnique({ where: { gameId_playerId: { gameId, playerId: userId } } }),
    ]);
    if (!user || user.isBlocked) fail(403, 'USER_BLOCKED', 'Аккаунт заблокирован');
    if (!booking || (booking.status !== 'HELD' && booking.status !== 'PAID')) fail(403, 'CHAT_FORBIDDEN', 'Чат доступен только участникам с бронью');
  }

  private present(m: { id: number; gameId: number; text: string; sentAt: Date; author: { id: number; name: string; photoUrl: string | null } }, organizerId: number) {
    return { id: m.id, gameId: m.gameId, text: m.text, sentAt: m.sentAt, author: { id: m.author.id, name: m.author.name, photoUrl: m.author.photoUrl, isOrganizer: m.author.id === organizerId } };
  }

  async history(gameId: number, userId: number) {
    await this.assertAccess(gameId, userId);
    const game = await this.prisma.game.findUniqueOrThrow({ where: { id: gameId }, select: { organizerId: true } });
    const rows = await this.prisma.chatMessage.findMany({
      where: { gameId, isHidden: false },
      include: { author: { select: { id: true, name: true, photoUrl: true } } },
      orderBy: { sentAt: 'desc' },
      take: 200,
    });
    return rows.reverse().map((m) => this.present(m, game.organizerId));
  }

  async send(gameId: number, userId: number, text: string) {
    await this.assertAccess(gameId, userId);
    const clean = text.trim();
    if (!clean) fail(400, 'MESSAGE_EMPTY', 'Пустое сообщение');
    const game = await this.prisma.game.findUniqueOrThrow({ where: { id: gameId }, select: { organizerId: true } });
    const m = await this.prisma.chatMessage.create({
      data: { gameId, authorId: userId, text: clean.slice(0, 1000) },
      include: { author: { select: { id: true, name: true, photoUrl: true } } },
    });
    const message = this.present(m, game.organizerId);
    // Рассылка участникам идёт через сервис чата (Socket.IO) по каналу Redis.
    await this.redis.publishChat({ type: 'message', gameId, message });
    return message;
  }
}
