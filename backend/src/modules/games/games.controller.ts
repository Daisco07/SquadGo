import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, OptionalUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { BookingsService } from '../bookings/bookings.service.js';
import { ChatService } from '../chat/chat.service.js';
import { AttendanceDto, CreateGameDto, ListGamesDto, MessageDto, RateDto } from './games.dto.js';
import { GamesService } from './games.service.js';

/** Основные методы API недели 9: /matches. */
@Controller('matches')
export class GamesController {
  constructor(
    private readonly games: GamesService,
    private readonly bookings: BookingsService,
    private readonly chat: ChatService,
  ) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  list(@Query() filters: ListGamesDto, @OptionalUser() user?: AuthUser) {
    return this.games.list(filters, user);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: AuthUser) {
    return this.games.mine(user);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  get(@Param('id', ParseIntPipe) id: number, @OptionalUser() user?: AuthUser) {
    return this.games.get(id, user);
  }

  @Get(':id/participants')
  @UseGuards(OptionalJwtAuthGuard)
  participants(@Param('id', ParseIntPipe) id: number, @OptionalUser() user?: AuthUser) {
    return this.games.participants(id, user);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateGameDto) {
    return this.games.create(user, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.games.cancelByOrganizer(user, id);
  }

  @Post(':id/book')
  @UseGuards(JwtAuthGuard)
  book(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.bookings.book(user, id);
  }

  @Delete(':id/book')
  @UseGuards(JwtAuthGuard)
  cancelBooking(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.bookings.cancel(user, id);
  }

  @Post(':id/kick/:userId')
  @UseGuards(JwtAuthGuard)
  kick(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('userId', ParseIntPipe) playerId: number) {
    return this.games.kick(user, id, playerId);
  }

  @Post(':id/attendance')
  @UseGuards(JwtAuthGuard)
  attendance(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: AttendanceDto) {
    return this.games.attendance(user, id, dto);
  }

  @Get(':id/ratings')
  @UseGuards(JwtAuthGuard)
  ratingCandidates(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.games.ratingCandidates(user, id);
  }

  @Post(':id/ratings')
  @UseGuards(JwtAuthGuard)
  rate(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: RateDto) {
    return this.games.rate(user, id, dto);
  }

  @Get(':id/operations')
  @UseGuards(JwtAuthGuard)
  operations(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.games.myOperations(user, id);
  }

  @Get(':id/messages')
  @UseGuards(JwtAuthGuard)
  messages(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.history(id, user.id);
  }

  @Post(':id/messages')
  @UseGuards(JwtAuthGuard)
  send(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: MessageDto) {
    return this.chat.send(id, user.id, dto.text);
  }
}
