import { Controller, Delete, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { FavoritesService } from './favorites.service.js';

@Controller('favorites')
@UseGuards(JwtAuthGuard)
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.favoritesService.list(user.id);
  }

  @Post(':gameId')
  add(@CurrentUser() user: AuthUser, @Param('gameId', ParseUUIDPipe) gameId: string) {
    return this.favoritesService.add(user.id, gameId);
  }

  @Delete(':gameId')
  remove(@CurrentUser() user: AuthUser, @Param('gameId', ParseUUIDPipe) gameId: string) {
    return this.favoritesService.remove(user.id, gameId);
  }
}
