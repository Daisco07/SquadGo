import { Body, Controller, Delete, Get, Module, Param, ParseIntPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { AdminListQuery, AdminService, ComplaintDto, ResolveDto, SettingDto } from './admin.service.js';

@Controller('complaints')
@UseGuards(JwtAuthGuard)
export class ComplaintsController {
  constructor(private readonly admin: AdminService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: ComplaintDto) {
    return this.admin.complain(user, dto);
  }
}

/** Админ-панель: только роль admin (S-05). */
@Controller('admin')
@UseGuards(JwtAuthGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('complaints')
  complaints(@Query() query: AdminListQuery) {
    return this.admin.complaints(query);
  }

  @Get('complaints/:id')
  complaint(@Param('id', ParseIntPipe) id: number) {
    return this.admin.complaint(id);
  }

  @Post('complaints/:id/resolve')
  resolve(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: ResolveDto) {
    return this.admin.resolve(user, id, dto);
  }

  @Get('users')
  users(@Query() query: AdminListQuery) {
    return this.admin.users(query);
  }

  @Post('users/:id/block')
  block(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.admin.block(user, id);
  }

  @Post('users/:id/unblock')
  unblock(@Param('id', ParseIntPipe) id: number) {
    return this.admin.unblock(id);
  }

  @Get('games')
  games(@Query() query: AdminListQuery) {
    return this.admin.games(query);
  }

  @Delete('games/:id')
  cancelGame(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.admin.cancelGame(user, id);
  }

  @Get('operations')
  operations(@Query() query: AdminListQuery) {
    return this.admin.operations(query);
  }

  @Get('settings')
  settings() {
    return this.admin.settingsList();
  }

  @Put('settings/:key')
  updateSetting(@Param('key') key: string, @Body() dto: SettingDto) {
    return this.admin.updateSetting(key, dto.value);
  }
}

@Module({ controllers: [ComplaintsController, AdminController], providers: [AdminService] })
export class AdminModule {}
