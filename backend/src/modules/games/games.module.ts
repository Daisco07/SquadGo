import { Global, Module } from '@nestjs/common';
import { BookingsService } from '../bookings/bookings.service.js';
import { ChatService } from '../chat/chat.service.js';
import { UsersModule } from '../users/users.module.js';
import { GamesController } from './games.controller.js';
import { GamesService } from './games.service.js';
import { LifecycleService } from './lifecycle.service.js';

/** Жизненный цикл игры нужен и API, и воркеру. */
@Global()
@Module({ providers: [LifecycleService], exports: [LifecycleService] })
export class LifecycleModule {}

@Module({
  imports: [UsersModule],
  controllers: [GamesController],
  providers: [GamesService, BookingsService, ChatService],
  exports: [GamesService, ChatService],
})
export class GamesModule {}
