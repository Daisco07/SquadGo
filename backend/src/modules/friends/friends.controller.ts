import {
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { FriendsService } from './friends.service.js';

@Controller('friends')
@UseGuards(JwtAuthGuard)
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.friends.list(user.id);
  }

  @Get(':userId')
  status(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseIntPipe) other: number,
  ) {
    return this.friends.status(user.id, other);
  }

  @Post(':userId/request')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  request(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseIntPipe) other: number,
  ) {
    return this.friends.request(user.id, other);
  }

  @Post(':userId/accept')
  accept(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseIntPipe) other: number,
  ) {
    return this.friends.accept(user.id, other);
  }

  @Post('invite/:gameId/:userId')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  invite(
    @CurrentUser() user: AuthUser,
    @Param('gameId', ParseIntPipe) gameId: number,
    @Param('userId', ParseIntPipe) other: number,
  ) {
    return this.friends.invite(user.id, gameId, other);
  }

  @Delete(':userId')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseIntPipe) other: number,
  ) {
    return this.friends.remove(user.id, other);
  }
}