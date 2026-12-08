import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EmailAuthController } from './email-auth.controller.js';
import { EmailAuthService } from './email-auth.service.js';
import { EmailDeliveryService } from './email-delivery.service.js';

@Module({
  imports: [AuthModule],
  controllers: [EmailAuthController],
  providers: [EmailAuthService, EmailDeliveryService],
})
export class EmailAuthModule {}