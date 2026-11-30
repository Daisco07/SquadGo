import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { QueueModule } from './common/queue/queue.module.js';
import { RedisModule } from './common/redis/redis.module.js';
import { SettingsModule } from './common/settings/settings.service.js';
import { PrismaModule } from './database/prisma.module.js';
import { AuthCoreModule } from './modules/auth/auth.module.js';
import { LifecycleModule } from './modules/games/games.module.js';
import { NotificationsCoreModule } from './modules/notifications/notifications.module.js';
import { PaymentsCoreModule } from './modules/payments/payments.module.js';

/**
 * Общее ядро модульного монолита (неделя 9): база, Redis, очереди, настройки, платежи, уведомления
 * и жизненный цикл игры. Его подключают все три процесса: API, сервис чата и воркер.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    QueueModule,
    SettingsModule,
    AuthCoreModule,
    PaymentsCoreModule,
    NotificationsCoreModule,
    LifecycleModule,
  ],
})
export class CoreModule {}
