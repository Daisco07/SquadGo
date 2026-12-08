import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { CoreModule } from './core.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { EmailAuthModule } from './modules/email-auth/email-auth.module.js';
import { DictionariesModule } from './modules/dictionaries/dictionaries.module.js';
import { FriendsModule } from './modules/friends/friends.module.js';
import { GamesModule } from './modules/games/games.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { VenuesModule } from './modules/venues/venues.module.js';

/** API-сервер: REST-модули Auth, Users, Venues, Games/Bookings, Payments, Ratings, Moderation, Notifications, Settings. */
@Module({
  imports: [
    CoreModule,
    // Базовый лимит; для /auth заданы более строгие значения через @Throttle.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    AuthModule,
    EmailAuthModule,
    UsersModule,
    DictionariesModule,
    PaymentsModule,
    NotificationsModule,
    VenuesModule,
    FriendsModule,
    GamesModule,
    AdminModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
