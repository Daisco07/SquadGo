import { Injectable, Logger } from '@nestjs/common';
import { dec, money } from '../../common/money.js';
import { QueueService } from '../../common/queue/queue.service.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { SettingsService } from '../../common/settings/settings.service.js';
import { hours } from '../../common/time.js';
import { PrismaService } from '../../database/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { beginGameCancellation } from './game-cancellation.js';

export type CancelReason = 'min_not_reached' | 'organizer' | 'landlord' | 'admin';

/**
 * Жизненный цикл игры — общий для API и воркера (неделя 9: «таймеры, статусы и платёжные решения живут на сервере»).
 * Переходы статусов — по разделу 5 ТЗ и диаграммам 07, 08, 10, 11, 12 архитектуры.
 */
@Injectable()
export class LifecycleService {
  private readonly logger = new Logger(LifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
    private readonly settings: SettingsService,
  ) {}

  private heldBookings(gameId: number) {
    return this.prisma.booking.findMany({ where: { gameId, status: 'HELD' }, include: { card: true }, orderBy: { id: 'asc' } });
  }

  /** Снять заморозку одной брони (FR-13, FR-20, FR-28) и закрыть доступ к чату. */
  async releaseBooking(bookingId: number, reason: 'player' | 'excluded' | 'hold_invalid' | 'game_cancelled' | 'blocked') {
    const b = await this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    if (b.status !== 'HELD' || !b.holdRef) {
      throw new Error(`Booking ${bookingId} cannot be safely released without an active Hold`);
    }

    // A failed or unknown Void must never release the seat.
    const result = await this.payments.void(b.id, b.holdRef, money(b.amount));
    if (!result.ok) {
      this.logger.warn(`Void failed for booking ${b.id}: ${result.message ?? 'unknown'}`);
      throw new Error(`Void failed for booking ${b.id}; reconciliation required`);
    }

    const updated = await this.prisma.booking.updateMany({
      where: { id: b.id, status: 'HELD', holdRef: b.holdRef },
      data: { status: 'CANCELLED', cancelReason: reason },
    });
    if (updated.count !== 1) {
      throw new Error(`Booking ${b.id} changed during Void; reconciliation required`);
    }
    await this.redis.publishChat({ type: 'revoke', gameId: b.gameId, userId: b.playerId });
  }

  /**
   * Закрыть набор и списать средства (UC-08, Д-09, FR-07, FR-15).
   * trigger = full — занято последнее место; deadline — за 3 часа набран минимум (FR-14).
   */
  async capture(gameId: number, trigger: 'full' | 'deadline'): Promise<string> {
    const outcome = await this.redis.withLock(`game:${gameId}`, async () => {
      const game = await this.prisma.game.findUnique({ where: { id: gameId } });
      if (!game || game.status !== 'OPEN') return 'skip';
      const held = await this.heldBookings(gameId);
      if (trigger === 'full' && held.length < game.seatsTotal) return 'not_full';
      if (trigger === 'deadline' && held.length < game.minPlayers) return 'below_min';

      // Д-09: сначала проверяем все холды. При недействительном не списываем ни у кого (FR-15).
      const invalid = [];
      for (const b of held) if (!b.holdRef || !(await this.payments.gateway.isHoldValid(b.holdRef))) invalid.push(b);
      if (invalid.length) {
        for (const b of invalid) {
          await this.prisma.booking.update({ where: { id: b.id }, data: { status: 'CANCELLED', cancelReason: 'hold_invalid' } });
          await this.redis.publishChat({ type: 'revoke', gameId, userId: b.playerId });
        }
        await this.notifications.notify(invalid.map((b) => b.playerId), 'slot_released_payment', gameId);
        return 'hold_invalid';
      }

      // Capture каждому участнику с ключом идемпотентности.
      const captured: typeof held = [];
      let failed: (typeof held)[number] | null = null;
      for (const b of held) {
        const res = await this.payments.capture(b.id, b.holdRef!, money(b.amount));
        if (res.ok) captured.push(b);
        else {
          failed = b;
          break;
        }
      }

      if (failed) {
        // FR-15: частичные списания компенсируются (Refund) и места снова замораживаются; проблемный слот освобождается.
        for (const b of captured) {
          await this.payments.refund(b.id, b.holdRef!, money(b.amount));
          const attempt = (await this.prisma.paymentOperation.count({ where: { bookingId: b.id, type: 'HOLD' } })) + 1;
          const again = b.card ? await this.payments.hold(b.id, b.card.cardToken, money(b.amount), attempt) : { ok: false };
          if (again.ok && 'ref' in again && again.ref) await this.prisma.booking.update({ where: { id: b.id }, data: { holdRef: again.ref } });
          else await this.prisma.booking.update({ where: { id: b.id }, data: { status: 'CANCELLED', cancelReason: 'hold_invalid' } });
        }
        await this.prisma.booking.update({ where: { id: failed.id }, data: { status: 'CANCELLED', cancelReason: 'hold_invalid' } });
        await this.redis.publishChat({ type: 'revoke', gameId, userId: failed.playerId });
        await this.notifications.notify([failed.playerId], 'slot_released_payment', gameId);
        return 'capture_failed';
      }

      // Capture may have completed after a cancellation gate closed the game.
      // Never resurrect CANCELLED as FULL or mark its bookings PAID.
      const committed = await this.prisma.$transaction(async (tx) => {
        const transitioned = await tx.game.updateMany({
          where: { id: gameId, status: 'OPEN' },
          data: { status: 'FULL' },
        });
        if (transitioned.count !== 1) return false;
        const updated = await tx.booking.updateMany({
          where: { id: { in: held.map((b) => b.id) }, status: 'HELD' },
          data: { status: 'PAID' },
        });
        if (updated.count !== held.length) {
          throw new Error(`Capture bookings changed for game ${gameId}; reconciliation required`);
        }
        return true;
      });
      if (!committed) {
        // The gateway may already have captured funds. Retain booking state
        // for a dedicated refund/reconciliation worker; do not claim success.
        this.logger.error(`Game ${gameId} closed during Capture; reconciliation required`);
        return 'capture_reconciliation_required';
      }
      await this.queue.remove('deadline', gameId);
      await this.notifications.notify(held.map((b) => b.playerId), 'game_full', gameId);
      return 'full';
    });

    // После освобождения проблемных мест на дедлайне решаем судьбу игры ещё раз: минимум или отмена.
    if (trigger === 'deadline' && (outcome === 'hold_invalid' || outcome === 'capture_failed')) return this.deadline(gameId);
    return outcome;
  }

  /** Таймер за 3 часа до старта (UC-09, FR-08, FR-14). */
  async deadline(gameId: number): Promise<string> {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game || game.status !== 'OPEN') return 'skip';
    const held = await this.prisma.booking.count({ where: { gameId, status: 'HELD' } });
    if (held < game.minPlayers) {
      await this.cancel(gameId, 'min_not_reached', null);
      return 'cancelled';
    }
    return this.capture(gameId, 'deadline');
  }

  /**
   * Отмена игры (диаграмма 08): до списания — Void всех заморозок, после — Refund полной суммы (FR-16).
   * Часы площадки освобождаются, а при отмене арендодателем снимаются с публикации (FR-22).
   */
  async cancel(gameId: number, reason: CancelReason, byUserId: number | null) {
    // PostgreSQL is the authoritative admission gate. Close the game BEFORE
    // talking to the payment gateway, using the same Game row lock as booking.
    const transition = await beginGameCancellation(this.prisma, gameId, reason, byUserId);
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      include: { bookings: true },
    });
    if (!game || game.status !== 'CANCELLED') return false;

    // Retry compensations even when the game was cancelled previously.
    const participants = game.bookings
      .filter((b) => b.status === 'HELD' || b.status === 'PAID')
      .map((b) => b.playerId);

    for (const b of game.bookings) {
      // PENDING can represent an in-flight/unknown Hold. Do not free it yet.
      if (b.status === 'PENDING') continue;
      if ((b.status !== 'HELD' && b.status !== 'PAID') || !b.holdRef) continue;

      try {
        if (b.status === 'HELD') {
          const result = await this.payments.void(b.id, b.holdRef, money(b.amount));
          if (!result.ok) {
            this.logger.warn(`Cancellation Void failed booking=${b.id}: ${result.message ?? 'unknown'}`);
            continue;
          }
          await this.prisma.booking.updateMany({
            where: { id: b.id, gameId, status: 'HELD', holdRef: b.holdRef },
            data: { status: 'CANCELLED', cancelReason: 'game_cancelled' },
          });
        } else {
          const result = await this.payments.refund(b.id, b.holdRef, money(b.amount));
          if (!result.ok) {
            this.logger.error(`Cancellation Refund failed booking=${b.id}: ${result.message ?? 'unknown'}`);
            continue;
          }
          await this.prisma.booking.updateMany({
            where: { id: b.id, gameId, status: 'PAID', holdRef: b.holdRef },
            data: { status: 'REFUNDED' },
          });
        }
      } catch (error) {
        // A timeout is NOT proof of payment failure or reversal.
        this.logger.error(`Cancellation needs reconciliation booking=${b.id}: ${String(error)}`);
      }
    }

    if (transition.changed) {
      await Promise.all((['deadline', 'capture', 'complete'] as const)
        .map((name) => this.queue.remove(name, gameId)));
      await this.notifications.notify(participants, 'game_cancelled', gameId);
      for (const userId of participants) {
        await this.redis.publishChat({ type: 'revoke', gameId, userId });
      }
    }

    const remaining = await this.prisma.booking.count({
      where: { gameId, status: { in: ['PENDING', 'HELD', 'PAID'] } },
    });
    if (remaining > 0) {
      this.logger.warn(`Cancelled game ${gameId}: ${remaining} unsettled bookings`);
    }

    // Do NOT call finalizeCancelledGame here: the existing payment journal
    // records operations AFTER gateway calls, so missing records are ambiguous.
    // Keep the venue slot BLOCKED until durable payment reconciliation exists.
    return transition.changed;
  }

  /** Завершение игры по окончании аренды (S-03): открываются оценки и явка, планируется выплата. */
  async complete(gameId: number) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId }, include: { venueSlot: true, bookings: true } });
    if (!game || game.status !== 'FULL') return 'skip';
    if (game.venueSlot.endTime.getTime() > Date.now()) {
      await this.queue.add({ name: 'complete', gameId }, game.venueSlot.endTime, `-r${Date.now()}`);
      return 'rescheduled';
    }
    await this.prisma.game.update({ where: { id: gameId }, data: { status: 'COMPLETED' } });
    await this.notifications.notify(game.bookings.filter((b) => b.status === 'PAID').map((b) => b.playerId), 'game_completed', gameId);
    const delayDays = await this.settings.number('payout_delay_days');
    await this.queue.add({ name: 'payout', gameId }, new Date(Date.now() + hours(delayDays * 24)));
    return 'completed';
  }

  /** Выплата арендодателю: сумма Capture минус комиссия, одна выплата на игру (Д-06, FR-23). */
  async payout(gameId: number) {
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      include: { payout: true, bookings: { where: { status: 'PAID' } }, venueSlot: { include: { venue: { include: { owner: true } } } } },
    });
    if (!game || game.status !== 'COMPLETED') return 'skip';
    if (game.payout?.status === 'PAID') return 'already_paid';

    const gross = game.bookings.reduce((sum, b) => sum + money(b.amount), 0);
    const percent = await this.settings.number('commission_percent');
    const commission = Math.round(gross * percent) / 100;
    const landlord = game.venueSlot.venue.owner;
    const payout =
      game.payout ??
      (await this.prisma.payout.create({
        data: { gameId, landlordId: landlord.id, grossAmount: dec(gross), commissionAmount: dec(commission), payoutAmount: dec(gross - commission) },
      }));

    // Нет реквизитов — выплата ждёт, пока арендодатель подключит их через шлюз.
    if (!landlord.payoutToken) return 'waiting_account';

    const attempt = (await this.prisma.paymentOperation.count({ where: { payoutId: payout.id } })) + 1;
    const res = await this.payments.payout(payout.id, landlord.payoutToken, money(payout.payoutAmount), attempt);
    await this.prisma.payout.update({
      where: { id: payout.id },
      data: res.ok ? { status: 'PAID', paidAt: new Date() } : { status: 'ERROR' },
    });
    return res.ok ? 'paid' : 'error';
  }
}
