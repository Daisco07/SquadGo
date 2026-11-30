import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';

/** Значения по умолчанию для AppSetting: ТЗ оставляет их настраиваемыми (неделя 8, допущения). */
export const SETTING_DEFAULTS = {
  commission_percent: { value: '5', description: 'Комиссия сервиса с оплаченной игры, % (FR-23)' },
  max_hold_days: { value: '7', description: 'Максимальный срок заморозки: игру позже нельзя создать (FR-17)' },
  min_hours_before_start: { value: '4', description: 'Минимум часов до начала при создании игры (FR-17)' },
  deadline_hours: { value: '3', description: 'За сколько часов до начала проверяется состав (FR-08)' },
  payout_delay_days: { value: '1', description: 'Через сколько дней после завершения выплата (FR-23)' },
  rating_window_hours: { value: '24', description: 'Окно оценок и явки после игры, ч (FR-11, FR-24)' },
  sms_code_ttl_sec: { value: '300', description: 'Срок жизни SMS-кода, с (FR-01)' },
  sms_resend_sec: { value: '60', description: 'Пауза перед повторной отправкой кода, с (S-01)' },
  sms_daily_limit: { value: '10', description: 'Лимит SMS на номер в сутки (S-01)' },
  sms_max_attempts: { value: '5', description: 'Попыток ввода одного кода (S-01)' },
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async number(key: SettingKey): Promise<number> {
    const row = await this.prisma.appSetting.findUnique({ where: { key } });
    const n = Number(row?.value ?? SETTING_DEFAULTS[key].value);
    return Number.isFinite(n) ? n : Number(SETTING_DEFAULTS[key].value);
  }

  async all() {
    const rows = await this.prisma.appSetting.findMany();
    return (Object.keys(SETTING_DEFAULTS) as SettingKey[]).map((key) => {
      const row = rows.find((r) => r.key === key);
      return { key, value: row?.value ?? SETTING_DEFAULTS[key].value, description: row?.description ?? SETTING_DEFAULTS[key].description };
    });
  }

  set(key: SettingKey, value: string) {
    return this.prisma.appSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value, description: SETTING_DEFAULTS[key].description },
    });
  }
}

@Global()
@Module({ providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
