import { Body, Controller, Inject, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, OptionalUser, Roles } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { fail } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { PAYMENT_GATEWAY, type PaymentGateway } from '../payments/payment-gateway.js';
import { SlotDto, SlotsQuery, UpdateVenueDto, VenueDto, VenuesService } from './venues.service.js';

class PayoutAccountDto {
  @IsString() @Length(18, 40) iban: string;
}

@Controller()
export class VenuesController {
  constructor(
    private readonly venues: VenuesService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly prisma: PrismaService,
  ) {}

  @Post('venues')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  create(@CurrentUser() user: AuthUser, @Body() dto: VenueDto) {
    return this.venues.create(user, dto);
  }

  /** Available to all players, without landlord-only permissions. */
  @Get('venues')
  listPublic(@Query() query: SlotsQuery) {
    return this.venues.listPublic(query);
  }
  @Get('venues/mine')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  mine(@CurrentUser() user: AuthUser) {
    return this.venues.mine(user);
  }

  @Get('venues/mine/payouts')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  payouts(@CurrentUser() user: AuthUser) {
    return this.venues.payouts(user);
  }

  @Get('venues/:id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.venues.get(id);
  }

  @Patch('venues/:id')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateVenueDto) {
    return this.venues.update(user, id, dto);
  }

  /** Удаление площадки (в архив). */
  @Delete('venues/:id')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.venues.remove(user, id);
  }

  @Get('venues/:id/slots')
  @UseGuards(OptionalJwtAuthGuard)
  slots(@Param('id', ParseIntPipe) id: number, @Query() query: SlotsQuery, @OptionalUser() user?: AuthUser) {
    return this.venues.slots(id, query, user);
  }

  @Post('venues/:id/slots')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  publish(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: SlotDto) {
    return this.venues.publish(user, id, dto);
  }

  @Delete('slots/:id')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  withdraw(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.venues.withdraw(user, id);
  }

  /** Реквизиты выплаты арендодателя хранятся у шлюза, в БД — только payout_token (FR-23). */
  @Put('users/me/payout-account')
  @UseGuards(JwtAuthGuard)
  @Roles('LANDLORD')
  async payoutAccount(@CurrentUser() user: AuthUser, @Body() dto: PayoutAccountDto) {
    const result = await this.gateway.tokenizePayoutAccount(dto.iban);
    if ('error' in result) fail(400, 'IBAN_INVALID', result.error);
    await this.prisma.user.update({ where: { id: user.id }, data: { payoutToken: result.token } });
    await this.venues.retryPendingPayouts(user.id);
    return { success: true };
  }

  /** Свободные часы для Организатора при создании игры (UC-12). */
  @Get('slots/available')
  available(@Query() query: SlotsQuery) {
    return this.venues.available(query);
  }
}
