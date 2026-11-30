import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SmsProvider } from './sms.provider.js';

/** JWT и гварды общие для всех модулей. */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  providers: [JwtAuthGuard, OptionalJwtAuthGuard],
  exports: [JwtAuthGuard, OptionalJwtAuthGuard],
})
export class AuthCoreModule {}

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [AuthService, SmsProvider],
  exports: [AuthService],
})
export class AuthModule {}
