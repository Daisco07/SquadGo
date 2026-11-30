import { Body, Controller, Inject, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsInt, IsString, Length, Matches, Max, Min } from 'class-validator';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { fail } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { TestPaymentGateway } from './test-gateway.js';
import { PAYMENT_GATEWAY, type PaymentGateway } from './payment-gateway.js';

class TokenizeDto {
  @IsString() @Matches(/^[\d ]{13,23}$/) number: string;
  @IsInt() @Min(1) @Max(12) expMonth: number;
  @IsInt() @Min(0) @Max(2100) expYear: number;
  @IsString() @Matches(/^\d{3,4}$/) cvc: string;
}

class AttachCardDto {
  @IsString() @Length(10, 100) cardToken: string;
}

/**
 * Защищённая форма шлюза в тестовом режиме (S-02): PAN и CVV приходят сюда и сразу превращаются в токен.
 * В боевом запуске эту форму показывает сам платёжный сервис, а SquadGo получает только card_token.
 */
@Controller('test-gateway')
@UseGuards(ThrottlerGuard)
export class TestGatewayController {
  constructor(private readonly gateway: TestPaymentGateway) {}

  @Post('tokenize')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  async tokenize(@Body() dto: TokenizeDto) {
    const result = await this.gateway.tokenize(dto.number, dto.expMonth, dto.expYear);
    if ('error' in result) fail(400, 'CARD_INVALID', result.error);
    return result;
  }
}

@Controller('users/me')
@UseGuards(JwtAuthGuard)
export class CardsController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  @Get('cards')
  async list(@CurrentUser() user: AuthUser) {
    const cards = await this.prisma.paymentCard.findMany({ where: { userId: user.id, isActive: true }, orderBy: { createdAt: 'desc' } });
    // Токен наружу не отдаём: приложению достаточно последних 4 цифр.
    return cards.map((c, i) => ({ id: c.id, last4: c.cardLast4, primary: i === 0, createdAt: c.createdAt }));
  }

  /** Привязать карту по токену шлюза (S-02). Новая карта становится основной для заморозок. */
  @Post('cards')
  async attach(@CurrentUser() user: AuthUser, @Body() dto: AttachCardDto) {
    const info = await this.gateway.cardInfo(dto.cardToken);
    if (!info) fail(400, 'CARD_TOKEN_INVALID', 'Привязка не завершена: шлюз не подтвердил карту');
    const { last4 } = info;
    const card = await this.prisma.paymentCard.create({ data: { userId: user.id, cardToken: dto.cardToken, cardLast4: last4 } });
    return { id: card.id, last4: card.cardLast4, primary: true };
  }

  /** Сделать карту основной: она получает самую свежую дату и используется для следующих заморозок. */
  @Put('cards/:id/primary')
  async makePrimary(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    const card = await this.prisma.paymentCard.findFirst({ where: { id, userId: user.id, isActive: true } });
    if (!card) fail(404, 'NOT_FOUND', 'Карта не найдена');
    await this.prisma.paymentCard.update({ where: { id }, data: { createdAt: new Date() } });
    return { success: true };
  }

  @Delete('cards/:id')
  async detach(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    const card = await this.prisma.paymentCard.findFirst({ where: { id, userId: user.id, isActive: true } });
    if (!card) fail(404, 'NOT_FOUND', 'Карта не найдена');
    await this.prisma.paymentCard.update({ where: { id }, data: { isActive: false } });
    return { success: true };
  }
}
