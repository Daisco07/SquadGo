import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { fail } from '../../common/errors.js';
import { QueueService } from '../../common/queue/queue.service.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  reserveGameSeat,
  completePendingBooking,
  releasePendingBooking,
} from './booking-reservation.js';
import { GamesService } from '../games/games.service.js';
import { LifecycleService } from '../games/lifecycle.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PaymentsService } from '../payments/payments.service.js';

/** Бронь места (UC-04, UC-10, UC-11, Д-01). Hold — не списание; двойная бронь запрещена. */
@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly payments: PaymentsService,
    private readonly lifecycle: LifecycleService,
    private readonly notifications: NotificationsService,
    private readonly queue: QueueService,
    private readonly games: GamesService,
  ) {}

  /** POST /matches/:id/book — занять место с заморозкой средств (FR-05, FR-06, FR-12). */
  async book(user: AuthUser, gameId: number) {
    if (user.role !== 'PLAYER') {
      fail(403, 'FORBIDDEN_ROLE', 'Бронировать места может только игрок');
    }

    const card = await this.prisma.paymentCard.findFirst({
      where: { userId: user.id, isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!card) {
      fail(409, 'CARD_REQUIRED', 'Привяжите карту, чтобы занять место');
    }

    // The database reserves capacity before contacting the gateway.
    const reservation = await reserveGameSeat(
      this.prisma,
      gameId,
      user.id,
      card.id,
    );

    const bookingId = reservation.bookingId;

    // Preserve the existing idempotency-key convention.
    // Unknown payment outcomes require reconciliation before another attempt.
    let attempt: number;

    try {
      attempt = (
        await this.prisma.paymentOperation.count({
          where: { bookingId, type: 'HOLD' },
        })
      ) + 1;
    } catch {
      fail(
        503,
        'PAYMENT_STATUS_UNKNOWN',
        'Бронь сохранена, требуется проверка платежа',
      );
    }

    let hold: Awaited<ReturnType<PaymentsService['hold']>>;

    try {
      hold = await this.payments.hold(
        bookingId,
        card.cardToken,
        reservation.amount,
        attempt,
      );
    } catch {
      // The request may have reached the gateway.
      // Never free the seat without resolving the payment outcome.
      fail(
        503,
        'PAYMENT_STATUS_UNKNOWN',
        'Статус платежа неизвестен. Бронь ожидает проверки',
      );
    }

    if (!hold.ok) {
      await releasePendingBooking(this.prisma, gameId, bookingId);

      if (hold.code === 'insufficient_funds') {
        fail(
          402,
          'INSUFFICIENT_FUNDS',
          'Недостаточно средств. Привяжите другую карту',
        );
      }

      fail(
        402,
        'PAYMENT_DECLINED',
        hold.message ?? 'Платёж отклонён',
      );
    }

    if (!hold.ref) {
      fail(
        503,
        'PAYMENT_STATUS_UNKNOWN',
        'Платёж принят без подтверждённого идентификатора Hold',
      );
    }

    let settlement: {
      accepted: boolean;
      filled: boolean;
    };

    try {
      settlement = await completePendingBooking(
        this.prisma,
        gameId,
        bookingId,
        hold.ref,
      );
    } catch {
      // The Hold succeeded, but its database confirmation is uncertain.
      // A recovery process must determine the actual booking state.
      fail(
        503,
        'BOOKING_RECONCILIATION_REQUIRED',
        'Платёж выполнен, подтверждение брони требует проверки',
      );
    }

    if (!settlement.accepted) {
      // Game may have been cancelled during the payment request.
      // Release the Hold before releasing the pending reservation.
      let reversed = false;

      try {
        const result = await this.payments.void(
          bookingId,
          hold.ref,
          reservation.amount,
        );

        reversed = result.ok;
      } catch {
        reversed = false;
      }

      if (!reversed) {
        fail(
          503,
          'PAYMENT_REVERSAL_REQUIRED',
          'Не удалось подтвердить отмену заморозки средств',
        );
      }

      await releasePendingBooking(this.prisma, gameId, bookingId);

      fail(
        409,
        'GAME_NOT_OPEN',
        'Игра закрыта во время обработки платежа',
      );
    }

    if (settlement.filled) {
      await this.queue.add({ name: 'capture', gameId });
    }

    await this.notifications.notify(
      [user.id],
      'booking_confirmed',
      gameId,
    );

    return this.games.get(gameId, user);
  }
  /** DELETE /matches/:id/book — отменить свою бронь, пока «Сбор открыт» (Д-01, FR-13). */
  async cancel(user: AuthUser, gameId: number) {
    await this.redis.withLock(`game:${gameId}`, async () => {
      const game = await this.games.findOrFail(gameId);
      if (game.organizerId === user.id) fail(409, 'ORGANIZER_CANNOT_LEAVE', 'Организатор не может отменить свою бронь — отмените игру');
      const booking = game.bookings.find((b) => b.playerId === user.id);
      if (!booking || (booking.status !== 'HELD' && booking.status !== 'PAID')) fail(404, 'BOOKING_NOT_FOUND', 'Активная бронь не найдена');
      // «Оплачен» бывает только после набора состава — отмена уже недоступна (FR-13).
      if (game.status !== 'OPEN' || booking.status === 'PAID') fail(409, 'GAME_NOT_OPEN', 'После набора состава отмена брони недоступна');
      await this.lifecycle.releaseBooking(booking.id, 'player');
    });
    return this.games.get(gameId, user);
  }
}
