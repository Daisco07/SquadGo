import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, OptionalUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../../common/auth/optional-jwt-auth.guard.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { ListGamesDto } from './dto/list-games.dto.js';
import { UpdateGameDto } from './dto/update-game.dto.js';
import { GamesService } from './games.service.js';

@Controller('games')
export class GamesController {
  constructor(private readonly gamesService: GamesService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  list(@Query() query: ListGamesDto, @OptionalUser() user?: AuthUser) {
    return this.gamesService.list(query, user?.id);
  }

  @Get('organized/me')
  @UseGuards(JwtAuthGuard)
  organized(@CurrentUser() user: AuthUser) {
    return this.gamesService.organizedBy(user.id);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  get(@Param('id', ParseUUIDPipe) id: string, @OptionalUser() user?: AuthUser) {
    return this.gamesService.get(id, user?.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateGameDto) {
    return this.gamesService.create(user.id, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGameDto) {
    return this.gamesService.update(user.id, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.gamesService.cancel(user.id, id);
  }
}
