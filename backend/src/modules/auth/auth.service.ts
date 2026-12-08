import { Injectable, Logger } from '@nestjs/common';
import { isProfileComplete } from '../../common/profile-completion.js';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import type { User } from '../../generated/prisma/client.js';
import type { AccessPayload } from '../../common/auth/auth-user.js';
import { fail } from '../../common/errors.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { SettingsService } from '../../common/settings/settings.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import type { CompleteSmsRegistrationDto, EmailLoginDto, EmailRegisterDto, RegistrationProfileDto } from './auth.dto.js';
import { normalizeKzPhone } from './phone.js';
import { SmsProvider, SmsProviderRejectedError } from './sms.provider.js';

const REFRESH_TTL_SEC = 30 * 24 * 3600;
const REGISTRATION_TTL_SEC = 15 * 60;
const SMS_SEND_RESERVATION_SCRIPT = `
local cooldown = redis.call('PTTL', KEYS[1])

if cooldown > 0 then
  return 'cooldown:' .. tostring(cooldown)
end

local phoneUsed = tonumber(redis.call('GET', KEYS[2]) or '0')
local globalUsed = tonumber(redis.call('GET', KEYS[3]) or '0')

if phoneUsed >= tonumber(ARGV[1]) then
  return 'daily'
end

if globalUsed >= tonumber(ARGV[2]) then
  return 'global'
end

local phoneCount = redis.call('INCR', KEYS[2])
if phoneCount == 1 then
  redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
end

local globalCount = redis.call('INCR', KEYS[3])
if globalCount == 1 then
  redis.call('EXPIRE', KEYS[3], tonumber(ARGV[3]))
end

redis.call('SET', KEYS[4], ARGV[4], 'EX', tonumber(ARGV[5]))
redis.call('SET', KEYS[1], ARGV[7], 'EX', tonumber(ARGV[6]))

return 'ok'
`;

const SMS_REJECTED_ROLLBACK_SCRIPT = `
-- A late error must NEVER remove a newer SMS code or cooldown.
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
if redis.call('GET', KEYS[4]) ~= ARGV[2] then return 0 end
redis.call('DEL', KEYS[1], KEYS[4])
for i = 2, 3 do
  local count = tonumber(redis.call('GET', KEYS[i]) or '0')
  if count > 0 then
    redis.call('DECR', KEYS[i])
  end
end
return 1
`;
const hashCode = (phone: string, code: string) => {
  const secret = process.env.SMS_OTP_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SMS_OTP_SECRET is not configured');
  }
  return createHmac('sha256', secret).update(`${phone}:${code}`).digest('hex');
};

const VERIFY_SMS_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return -1 end

local stored = cjson.decode(raw)

if stored.hash == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return -2
end

local left = tonumber(stored.attemptsLeft) - 1

if left <= 0 then
  redis.call('DEL', KEYS[1])
  return 0
end

stored.attemptsLeft = left
redis.call('SET', KEYS[1], cjson.encode(stored), 'KEEPTTL')
return left
`;

/**
 * Вход и регистрация (UC-01, S-01, FR-01, FR-02).
 * Основной способ — номер телефона и одноразовый SMS-код; второй способ — email и пароль.
 * Access-токен короткий, refresh-токен хранится в Redis и меняется при каждом обновлении (неделя 9, слайд 9).
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    private readonly settings: SettingsService,
    private readonly sms: SmsProvider,
    private readonly users: UsersService,
  ) {}

  private phoneOrFail(raw: string) {
    const phone = normalizeKzPhone(raw);
    if (!phone) fail(400, 'PHONE_INVALID', 'Введите мобильный номер Казахстана: +7 7XX XXX-XX-XX');
    return phone;
  }

  /** POST /auth/sms/request — отправить одноразовый код (лимиты частоты и суточный лимит, S-01). */
  async requestSmsCode(rawPhone: string) {
    const phone = this.phoneOrFail(rawPhone);
    const r = this.redis.client;

    const [ttl, resend, daily, maxAttempts] = await Promise.all([
      this.settings.number('sms_code_ttl_sec'),
      this.settings.number('sms_resend_sec'),
      this.settings.number('sms_daily_limit'),
      this.settings.number('sms_max_attempts'),
    ]);

    const globalLimit = Number(
      process.env.SMS_GLOBAL_DAILY_LIMIT ?? '30',
    );

    const limits = [ttl, resend, daily, maxAttempts, globalLimit];

    if (limits.some(v => !Number.isSafeInteger(v) || v < 1)) {
      throw new Error('Invalid SMS limits configuration');
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const date = new Date().toISOString().slice(0, 10);

    const cooldownKey = `sms:cooldown:${phone}`;
    const phoneDailyKey = `sms:daily:${phone}:${date}`;
    const globalDailyKey = `sms:global:daily:${date}`;
    const codeKey = `sms:code:${phone}`;

    const reservationId = randomUUID();
    const payload = JSON.stringify({
      hash: hashCode(phone, code),
      attemptsLeft: maxAttempts,
    });

    const result = String(await r.eval(
      SMS_SEND_RESERVATION_SCRIPT,
      4,
      cooldownKey,
      phoneDailyKey,
      globalDailyKey,
      codeKey,
      daily,
      globalLimit,
      26 * 3600,
      payload,
      ttl,
      resend,
      reservationId,
    ));

    if (result.startsWith('cooldown:')) {
      const ms = Number(result.slice('cooldown:'.length));
      fail(
        429,
        'SMS_TOO_SOON',
        `Повторная отправка через ${Math.ceil(ms / 1000)} с`,
      );
    }

    if (result === 'daily') {
      fail(
        429,
        'SMS_DAILY_LIMIT',
        'Лимит SMS на сегодня исчерпан, попробуйте завтра',
      );
    }

    if (result === 'global') {
      fail(
        429,
        'SMS_GLOBAL_DAILY_LIMIT',
        'Дневной лимит отправки SMS временно исчерпан',
      );
    }

    if (result !== 'ok') {
      throw new Error('Unexpected SMS reservation state');
    }

    try {
      await this.sms.send(
        phone,
        `SquadGo: код входа ${code}. Никому не сообщайте его.`,
      );

    } catch (error) {
      if (error instanceof SmsProviderRejectedError) {
        try {
          await r.eval(
            SMS_REJECTED_ROLLBACK_SCRIPT,
            4,
            cooldownKey,
            phoneDailyKey,
            globalDailyKey,
            codeKey,
            reservationId,
            payload,
          );
        } catch {
          // Preserve the original provider rejection for the client.
          this.logger.error('Failed to roll back rejected SMS reservation');
        }
      }
      // Unknown delivery status is NOT rolled back: SMS may have been accepted.
      throw error;
    }

    return {
      sent: true,
      resendInSec: resend,
      expiresInSec: ttl,
    };
  }
  /** POST /auth/sms/verify — проверить код; существующему пользователю выдать сессию, новому — токен регистрации. */
  async verifySmsCode(rawPhone: string, code: string) {
    const phone = this.phoneOrFail(rawPhone);
    const key = `sms:code:${phone}`;

    const result = Number(
      await this.redis.client.eval(
        VERIFY_SMS_SCRIPT,
        1,
        key,
        hashCode(phone, code),
      ),
    );

    if (result === -1) {
      fail(400, 'SMS_CODE_EXPIRED', 'Код истёк или не запрашивался — запросите новый');
    }
    if (result === 0) {
      fail(400, 'SMS_CODE_ATTEMPTS', 'Код аннулирован: слишком много попыток. Запросите новый');
    }
    if (result > 0) {
      fail(400, 'SMS_CODE_WRONG', `Неверный код. Осталось попыток: ${result}`);
    }
    if (result !== -2) {
      throw new Error('Unexpected SMS verification state');
    }

    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (user) return { status: 'signed_in' as const, ...(await this.session(user)) };

    const registrationToken = randomUUID();
    await this.redis.client.set(
      `reg:${registrationToken}`,
      phone,
      'EX',
      REGISTRATION_TTL_SEC,
    );
    return { status: 'registration_required' as const, registrationToken };
  }
  /** POST /auth/sms/register — завершить регистрацию по телефону: имя, роль, язык, согласие. */
  async completeSmsRegistration(dto: CompleteSmsRegistrationDto) {
    const phone = await this.redis.client.getdel(`reg:${dto.registrationToken}`);
    if (!phone) fail(400, 'REGISTRATION_EXPIRED', 'Время регистрации истекло, войдите по номеру ещё раз');
    const user = await this.prisma.user.create({ data: { phone, ...this.profile(dto) } });
    return this.session(user);
  }

  /** Email OTP: existing users receive the same JWT/Redis refresh session as SMS users. */
  async sessionForVerifiedEmail(user: User) {
    return this.session(user);
  }

  /** Email OTP: register only after code verification and the full onboarding form. */
  async registerVerifiedEmail(email: string, dto: RegistrationProfileDto) {
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      fail(409, 'EMAIL_TAKEN', 'Этот email уже зарегистрирован');
    }
    const user = await this.prisma.user.create({
      data: { email, ...this.profile(dto) },
    });
    return this.session(user);
  }

  /** POST /auth/email/register — регистрация по email и паролю. */
  async registerByEmail(dto: EmailRegisterDto) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      fail(409, 'EMAIL_TAKEN', 'Этот email уже зарегистрирован');
    }
    const user = await this.prisma.user.create({
      data: { email, passwordHash: await bcrypt.hash(dto.password, 12), ...this.profile(dto) },
    });
    return this.session(user);
  }

  /** POST /auth/email/login — вход по email и паролю. */
  async loginByEmail(dto: EmailLoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() } });
    // Одинаковый ответ для неверного email и пароля — не раскрываем, какие адреса зарегистрированы.
    if (!user?.passwordHash || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      fail(401, 'CREDENTIALS_INVALID', 'Неверный email или пароль');
    }
    return this.session(user);
  }

  /** POST /auth/refresh — новая пара токенов; старый refresh-токен сразу недействителен. */
  async refresh(refreshToken: string) {
    const userId = await this.redis.client.getdel(`rt:${refreshToken}`);
    if (!userId) fail(401, 'REFRESH_INVALID', 'Сессия истекла, войдите снова');
    const user = await this.prisma.user.findUnique({ where: { id: Number(userId) } });
    if (!user) fail(401, 'REFRESH_INVALID', 'Сессия истекла, войдите снова');
    return this.session(user);
  }

  async logout(refreshToken: string) {
    const userId = await this.redis.client.getdel(`rt:${refreshToken}`);
    if (userId) await this.redis.client.srem(`rt:user:${userId}`, refreshToken);
    return { success: true };
  }

  /** Отзывает все сессии пользователя (используется при блокировке, FR-28). */
  async revokeAll(userId: number) {
    const tokens = await this.redis.client.smembers(`rt:user:${userId}`);
    if (tokens.length) await this.redis.client.del(...tokens.map((t) => `rt:${t}`));
    await this.redis.client.del(`rt:user:${userId}`);
  }

  private profile(dto: RegistrationProfileDto) {
    const sports = dto.sports ?? [];
    const city = dto.city?.trim() || null;
    const district = dto.district?.trim() || null;
    const level = dto.level ?? null;

    const complete = isProfileComplete({
      role: dto.role,
      name: dto.name,
      city,
      district,
      sports,
      level,
    });

    return {
      name: dto.name.trim(),
      surname: dto.surname?.trim() || null,
      city,
      district,
      sports,
      level,
      bio: dto.bio?.trim() || null,
      profileCompletedAt: complete ? new Date() : null,
      role: dto.role,
      language: dto.language,
      consentAt: new Date(),
    };
  }

  private async session(user: User) {
    if (user.isBlocked) fail(403, 'USER_BLOCKED', 'Аккаунт заблокирован');
    const payload: AccessPayload = { sub: user.id, role: user.role, typ: 'access' };
    const accessToken = await this.jwt.signAsync(payload, { expiresIn: '15m' });
    const refreshToken = randomUUID();
    await this.redis.client.multi()
      .set(`rt:${refreshToken}`, String(user.id), 'EX', REFRESH_TTL_SEC)
      .sadd(`rt:user:${user.id}`, refreshToken)
      .expire(`rt:user:${user.id}`, REFRESH_TTL_SEC)
      .exec();
    return { accessToken, refreshToken, user: await this.users.me(user.id) };
  }
}
