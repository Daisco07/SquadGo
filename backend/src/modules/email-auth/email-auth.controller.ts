import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  CompleteEmailRegistrationDto,
  RequestEmailCodeDto,
  VerifyEmailCodeDto,
} from './email-auth.dto.js';
import { EmailAuthService } from './email-auth.service.js';

@Controller('auth/email')
@UseGuards(ThrottlerGuard)
export class EmailAuthController {
  constructor(private readonly service: EmailAuthService) {}

  @Post('request')
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  request(@Body() dto: RequestEmailCodeDto) {
    return this.service.requestCode(dto.email, dto.flow);
  }

  @Post('verify')
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  verify(@Body() dto: VerifyEmailCodeDto) {
    return this.service.verifyCode(dto.email, dto.code);
  }

  @Post('complete-registration')
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  complete(@Body() dto: CompleteEmailRegistrationDto) {
    return this.service.completeRegistration(dto);
  }
}
