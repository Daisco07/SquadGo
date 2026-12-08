import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';

/** События FR-25. Тексты push — на языке получателя (NFR-06). */
export const NOTIFICATION_TEXTS = {
  booking_confirmed: { ru: ['Бронь подтверждена', 'Место занято, сумма заморожена'], kk: ['Брондау расталды', 'Орын алынды, сома бұғатталды'] },
  game_full: { ru: ['Состав набран', 'Игра состоится, средства списаны'], kk: ['Құрам жиналды', 'Ойын өтеді, қаражат есептен шығарылды'] },
  game_cancelled: { ru: ['Игра отменена', 'Заморозка снята или деньги возвращены'], kk: ['Ойын тоқтатылды', 'Бұғаттау алынды немесе ақша қайтарылды'] },
  player_excluded: { ru: ['Вы исключены из игры', 'Заморозка снята, повторная бронь недоступна'], kk: ['Сіз ойыннан шығарылдыңыз', 'Бұғаттау алынды, қайта брондау мүмкін емес'] },
  slot_released_payment: { ru: ['Место освобождено', 'Заморозка по карте стала недействительной'], kk: ['Орын босатылды', 'Карта бойынша бұғаттау жарамсыз болды'] },
  game_completed: { ru: ['Игра завершена', 'Оцените участников в течение 24 часов'], kk: ['Ойын аяқталды', 'Қатысушыларды 24 сағат ішінде бағалаңыз'] },
  friend_request_received: {
    ru: ['Заявка в друзья', 'Игрок хочет добавить вас в друзья'],
    kk: ['Достық сұрауы', 'Ойыншы сізді достар қатарына қосқысы келеді'],
  },
  friend_request_accepted: {
    ru: ['Заявка принята', 'Теперь вы можете играть вместе снова'],
    kk: ['Достық сұрауы қабылданды', 'Енді қайта бірге ойнай аласыздар'],
  },
  friend_game_invite: {
    ru: [
      'Приглашение на игру',
      'Друг приглашает вас сыграть вместе',
    ],
    kk: [
      'Ойынға шақыру',
      'Досыңыз бірге ойнауға шақырады',
    ],
  },
} as const;

export type NotificationType = keyof typeof NOTIFICATION_TEXTS;

/**
 * Уведомления (Д-11): запись Notification и отправка push через FCM / APNs по DeviceToken.
 * В учебном запуске push-провайдер не подключён: отправка пишется в лог воркера.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Push');

  constructor(private readonly prisma: PrismaService) {}

  async notify(userIds: number[], type: NotificationType, gameId?: number) {
    const ids = [...new Set(userIds)];
    if (!ids.length) return;
    await this.prisma.notification.createMany({ data: ids.map((userId) => ({ userId, gameId, type })) });
    const devices = await this.prisma.deviceToken.findMany({ where: { userId: { in: ids } }, include: { user: { select: { language: true } } } });
    for (const d of devices) {
      const [title] = NOTIFICATION_TEXTS[type][d.user.language === 'kk' ? 'kk' : 'ru'];
      this.logger.log(`${d.platform.toUpperCase()} → user ${d.userId}: ${title} (game ${gameId ?? '-'})`);
    }
  }

  async list(userId: number) {
    const [user, rows] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { language: true } }),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { sentAt: 'desc' },
        take: 100,
        include: { game: { include: { sport: true, venueSlot: { include: { venue: true } } } } },
      }),
    ]);
    const lang = user?.language === 'kk' ? 'kk' : 'ru';
    return rows.map((n) => {
      const texts = NOTIFICATION_TEXTS[n.type as NotificationType]?.[lang] ?? [n.type, ''];
      return {
        id: n.id,
        type: n.type,
        title: texts[0],
        text: texts[1],
        sentAt: n.sentAt,
        game: n.game
          ? { id: n.game.id, sport: { nameRu: n.game.sport.nameRu, nameKk: n.game.sport.nameKk }, venue: n.game.venueSlot.venue.name, startTime: n.game.venueSlot.startTime }
          : null,
      };
    });
  }
}
