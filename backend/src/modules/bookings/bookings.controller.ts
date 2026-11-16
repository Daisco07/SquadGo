import { Controller, Delete, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { BookingsService } from './bookings.service.js';

@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post(':gameId')
  book(@CurrentUser() user: AuthUser, @Param('gameId', ParseUUIDPipe) gameId: string) {
    return this.bookingsService.book(user.id, gameId);
  }

  @Delete(':gameId')
  cancel(@CurrentUser() user: AuthUser, @Param('gameId', ParseUUIDPipe) gameId: string) {
    return this.bookingsService.cancel(user.id, gameId);
  }

  @Get('me/games')
  mine(@CurrentUser() user: AuthUser) {
    return this.bookingsService.myGames(user.id);
  }
}
