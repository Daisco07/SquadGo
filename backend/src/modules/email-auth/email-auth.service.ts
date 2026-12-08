import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ThrottlerException as TooManyRequestsException } from '@nestjs/throttler';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service.js';
import { fail } from '../../common/errors.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { AuthService } from '../auth/auth.service.js';
import type { CompleteEmailRegistrationDto } from './email-auth.dto.js';
import { EmailDeliveryService } from './email-delivery.service.js';

const CODE_TTL_MS = 5 * 60_000;
const RESEND_DELAY_MS = 60_000;
const SEND_WINDOW_MS = 60 * 60_000;
const MAX_SENDS = 5;
const MAX_ATTEMPTS = 5;

@Injectable()
export class EmailAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly redis: RedisService,
    private readonly delivery: EmailDeliveryService,
  ) {}

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private secret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is missing');
    return secret;
  }

  private codeHash(email: string, code: string): string {
    return createHmac('sha256', this.secret())
      .update(`squadgo-email-code-v1:${email}:${code}`)
      .digest('hex');
  }


  async requestCode(inputEmail: string, flow?: 'login' | 'register') {
    if (flow === 'login') {
      const normalizedEmail = this.normalizeEmail(inputEmail);

      const account = await this.prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });

      if (!account) {
        fail(
          404,
          'EMAIL_NOT_REGISTERED',
          'Аккаунт с таким Email не найден. Сначала создайте аккаунт.',
        );
      }
    }
    const email = this.normalizeEmail(inputEmail);
    const now = new Date();

    const existing = await this.prisma.emailAuthChallenge.findUnique({
      where: { email },
    });

    if (existing && existing.resendAvailableAt > now) {
      const seconds = Math.ceil(
        (existing.resendAvailableAt.getTime() - now.getTime()) / 1000,
      );
      throw new TooManyRequestsException(
        `Please retry after ${seconds} seconds`,
      );
    }

    const sameWindow =
      existing !== null &&
      now.getTime() - existing.windowStartedAt.getTime() < SEND_WINDOW_MS;

    const sentCount = sameWindow ? existing.sentCount + 1 : 1;

    if (sentCount > MAX_SENDS) {
      throw new TooManyRequestsException(
        'Too many codes requested for this email',
      );
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const codeHash = this.codeHash(email, code);

    const data = {
      codeHash,
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
      resendAvailableAt: new Date(now.getTime() + RESEND_DELAY_MS),
      windowStartedAt:
        sameWindow && existing ? existing.windowStartedAt : now,
      sentCount,
      attempts: 0,
    };

    await this.prisma.emailAuthChallenge.upsert({
      where: { email },
      create: { email, ...data },
      update: data,
    });

    try {
      await this.delivery.sendCode(email, code);
    } catch {
      await this.prisma.emailAuthChallenge.deleteMany({
        where: { email, codeHash },
      });
      throw new ServiceUnavailableException(
        'Unable to send verification email',
      );
    }

    return {
      message: 'Verification code sent',
      expiresInSeconds: 300,
      resendAfterSeconds: 60,
    };
  }

  async verifyCode(inputEmail: string, code: string) {
    const email = this.normalizeEmail(inputEmail);
    const now = new Date();

    const challenge = await this.prisma.emailAuthChallenge.findUnique({
      where: { email },
    });

    if (
      !challenge ||
      challenge.expiresAt <= now ||
      challenge.attempts >= MAX_ATTEMPTS
    ) {
      throw new BadRequestException('Invalid or expired code');
    }

    const providedHash = Buffer.from(this.codeHash(email, code), 'hex');
    const expectedHash = Buffer.from(challenge.codeHash, 'hex');

    if (
      providedHash.length !== expectedHash.length ||
      !timingSafeEqual(providedHash, expectedHash)
    ) {
      await this.prisma.emailAuthChallenge.updateMany({
        where: {
          email,
          codeHash: challenge.codeHash,
          attempts: { lt: MAX_ATTEMPTS },
        },
        data: { attempts: { increment: 1 } },
      });

      throw new BadRequestException('Invalid or expired code');
    }

    const consumed = await this.prisma.emailAuthChallenge.deleteMany({
      where: {
        email,
        codeHash: challenge.codeHash,
        expiresAt: { gt: now },
        attempts: { lt: MAX_ATTEMPTS },
      },
    });

    if (consumed.count !== 1) {
      throw new BadRequestException('Invalid or expired code');
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user) {
      return { registrationRequired: false as const, ...(await this.auth.sessionForVerifiedEmail(user)) };
    }

    // Redis GETDEL on completion makes the registration token single use.
    const registrationToken = randomUUID();
    await this.redis.client.set(`email:reg:${registrationToken}`, email, 'EX', 600);

    return { registrationRequired: true as const, registrationToken };
  }

  async completeRegistration(dto: CompleteEmailRegistrationDto) {
    const email = await this.redis.client.getdel(`email:reg:${dto.registrationToken}`);
    if (!email) {
      throw new UnauthorizedException('Invalid or expired registration token');
    }

    try {
      return await this.auth.registerVerifiedEmail(email, dto);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }
}
