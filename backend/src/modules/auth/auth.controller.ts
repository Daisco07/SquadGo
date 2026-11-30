import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { CompleteSmsRegistrationDto, EmailLoginDto, EmailRegisterDto, RefreshDto, SmsRequestDto, SmsVerifyDto } from './auth.dto.js';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('sms/request')
  @HttpCode(200)
  // Лимит по IP; на сам номер действуют пауза перед повторной отправкой и суточный лимит (S-01).
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  requestCode(@Body() dto: SmsRequestDto) {
    return this.auth.requestSmsCode(dto.phone);
  }

  @Post('sms/verify')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  verifyCode(@Body() dto: SmsVerifyDto) {
    return this.auth.verifySmsCode(dto.phone, dto.code);
  }

  @Post('sms/register')
  @Throttle({ default: { ttl: 600_000, limit: 5 } })
  completeSmsRegistration(@Body() dto: CompleteSmsRegistrationDto) {
    return this.auth.completeSmsRegistration(dto);
  }

  @Post('email/register')
  @Throttle({ default: { ttl: 600_000, limit: 5 } })
  registerByEmail(@Body() dto: EmailRegisterDto) {
    return this.auth.registerByEmail(dto);
  }

  @Post('email/login')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  loginByEmail(@Body() dto: EmailLoginDto) {
    return this.auth.loginByEmail(dto);
  }

  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }
}
