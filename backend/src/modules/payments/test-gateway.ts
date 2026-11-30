import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RedisService } from '../../common/redis/redis.service.js';
import type { PaymentGateway, GatewayResult } from './payment-gateway.js';
export type { GatewayResult } from './payment-gateway.js';



type CardBehaviour = 'ok' | 'insufficient' | 'declined' | 'expire_hold';

/**
 * Платёжный шлюз в тестовом режиме (неделя 9: «шлюз в тестовом режиме, реальные деньги не списываются»).
 * Данные шлюза (карты, холды) живут в Redis — как будто это внешний сервис; в БД SquadGo только card_token (NFR-02).
 *
 * Тестовые карты (как у реальных шлюзов):
 *   4242 4242 4242 4242 — успешные операции;
 *   4000 0000 0000 9995 — недостаточно средств при заморозке (FR-06);
 *   4000 0000 0000 0002 — отказ банка;
 *   4000 0000 0000 0341 — заморозка проходит, но к моменту списания становится недействительной (FR-15).
 */
@Injectable()
export class TestPaymentGateway implements PaymentGateway {
  constructor(private readonly redis: RedisService) {}

  private get r() {
    return this.redis.client;
  }

  /** Форма шлюза: номер карты и CVV вводятся здесь и не попадают в базу SquadGo. */
  async tokenize(number: string, expMonth: number, expYear: number): Promise<{ token: string; last4: string } | { error: string }> {
    const digits = number.replace(/\D/g, '');
    if (!luhn(digits)) return { error: 'Неверный номер карты' };
    const now = new Date();
    const fullYear = expYear < 100 ? 2000 + expYear : expYear;
    if (expMonth < 1 || expMonth > 12 || fullYear < now.getUTCFullYear() || (fullYear === now.getUTCFullYear() && expMonth < now.getUTCMonth() + 1)) {
      return { error: 'Срок действия карты истёк' };
    }
    const behaviour: CardBehaviour =
      digits === '4000000000009995' ? 'insufficient' : digits === '4000000000000002' ? 'declined' : digits === '4000000000000341' ? 'expire_hold' : 'ok';
    const token = `tok_${randomUUID().replace(/-/g, '')}`;
    await this.r.set(`gw:card:${token}`, JSON.stringify({ last4: digits.slice(-4), behaviour }));
    return { token, last4: digits.slice(-4) };
  }

  /** Шлюз подтверждает токен карты и сообщает последние 4 цифры для показа. */
  async cardInfo(token: string): Promise<{ last4: string } | null> {
    const raw = await this.r.get(`gw:card:${token}`);
    return raw ? { last4: (JSON.parse(raw) as { last4: string }).last4 } : null;
  }

  async tokenizePayoutAccount(iban: string): Promise<{ token: string } | { error: string }> {
    const clean = iban.replace(/\s/g, '').toUpperCase();
    if (!/^KZ\d{2}[A-Z0-9]{16}$/.test(clean)) return { error: 'Неверный IBAN (KZ и 18 знаков)' };
    const token = `pyt_${randomUUID().replace(/-/g, '')}`;
    await this.r.set(`gw:payout:${token}`, clean.slice(-4));
    return { token };
  }

  /** Все операции идемпотентны по ключу: повтор возвращает прежний результат (NFR-09). */
  async resultByIdempotencyKey(
    key: string,
  ): Promise<GatewayResult | null> {
    const raw = await this.r.get(`gw:idem:${key}`);

    if (!raw) return null;

    const value: unknown = JSON.parse(raw);

    if (
      value === null ||
      typeof value !== 'object' ||
      !('ok' in value) ||
      typeof value.ok !== 'boolean'
    ) {
      throw new Error('Invalid stored gateway result');
    }

    return value as GatewayResult;
  }
  private async once(key: string, fn: () => Promise<GatewayResult>): Promise<GatewayResult> {
    const prev = await this.r.get(`gw:idem:${key}`);
    if (prev) return JSON.parse(prev) as GatewayResult;
    const result = await fn();
    await this.r.set(`gw:idem:${key}`, JSON.stringify(result), 'EX', 30 * 24 * 3600);
    return result;
  }

  hold(cardToken: string, amount: number, key: string) {
    return this.once(key, async () => {
      const raw = await this.r.get(`gw:card:${cardToken}`);
      if (!raw) return { ok: false, code: 'not_found', message: 'Карта не найдена у шлюза' };
      const card = JSON.parse(raw) as { behaviour: CardBehaviour };
      if (card.behaviour === 'insufficient') return { ok: false, code: 'insufficient_funds', message: 'Недостаточно средств' };
      if (card.behaviour === 'declined') return { ok: false, code: 'declined', message: 'Банк отклонил операцию' };
      const ref = `hold_${randomUUID().replace(/-/g, '')}`;
      await this.r.set(`gw:hold:${ref}`, JSON.stringify({ amount, state: 'held', valid: card.behaviour !== 'expire_hold' }));
      return { ok: true, ref };
    });
  }

  /** Проверка действительности холда перед списанием (Д-09, FR-15). */
  async isHoldValid(ref: string) {
    const raw = await this.r.get(`gw:hold:${ref}`);
    if (!raw) return false;
    const hold = JSON.parse(raw) as { state: string; valid: boolean };
    return hold.state === 'held' && hold.valid;
  }

  private async move(ref: string, from: string[], to: string): Promise<GatewayResult> {
    const raw = await this.r.get(`gw:hold:${ref}`);
    if (!raw) return { ok: false, code: 'not_found', message: 'Операция не найдена у шлюза' };
    const hold = JSON.parse(raw) as { state: string; valid: boolean; amount: number };
    if (!from.includes(hold.state)) return { ok: false, code: 'hold_invalid', message: `Нельзя выполнить из состояния ${hold.state}` };
    if (to === 'captured' && !hold.valid) return { ok: false, code: 'hold_invalid', message: 'Заморозка недействительна' };
    await this.r.set(`gw:hold:${ref}`, JSON.stringify({ ...hold, state: to }));
    return { ok: true, ref };
  }

  capture(ref: string, key: string) {
    return this.once(key, () => this.move(ref, ['held'], 'captured'));
  }

  void(ref: string, key: string) {
    return this.once(key, () => this.move(ref, ['held'], 'voided'));
  }

  refund(ref: string, key: string) {
    return this.once(key, () => this.move(ref, ['captured'], 'refunded'));
  }

  payout(payoutToken: string, amount: number, key: string) {
    return this.once(key, async () => {
      if (!(await this.r.get(`gw:payout:${payoutToken}`))) return { ok: false, code: 'not_found', message: 'Реквизиты не найдены у шлюза' };
      return { ok: true, ref: `po_${randomUUID().replace(/-/g, '')}`, message: `Выплата ${amount}` };
    });
  }
}

function luhn(digits: string) {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}
