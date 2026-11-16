import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { PrismaModule } from './database/prisma.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { VenuesModule } from './modules/venues/venues.module.js';
import { GamesModule } from './modules/games/games.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { FavoritesModule } from './modules/favorites/favorites.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Базовый лимит; для /auth заданы более строгие значения через @Throttle.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    VenuesModule,
    GamesModule,
    BookingsModule,
    FavoritesModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
