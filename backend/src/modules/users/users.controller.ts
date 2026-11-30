import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { ChangeRoleDto, DeviceDto, UpdateMeDto, UsersService } from './users.service.js';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.users.me(user.id);
  }

  @Patch('me')
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.users.update(user.id, dto);
  }

  @Put('me/role')
  changeRole(@CurrentUser() user: AuthUser, @Body() dto: ChangeRoleDto) {
    return this.users.changeRole(user.id, dto.role);
  }

  @Post('me/devices')
  registerDevice(@CurrentUser() user: AuthUser, @Body() dto: DeviceDto) {
    return this.users.registerDevice(user.id, dto);
  }

  /** Публичный профиль участника: имя, фото, рейтинг, неявки — без контактов (NFR-07). */
  @Get(':id')
  publicProfile(@Param('id', ParseIntPipe) id: number) {
    return this.users.publicProfile(id);
  }
}
