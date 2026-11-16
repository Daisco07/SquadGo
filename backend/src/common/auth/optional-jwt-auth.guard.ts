import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { AuthUser } from './auth-user.js';

type JwtPayload = { sub: string; email: string };

/**
 * Пропускает любой запрос, но если передан валидный Bearer-токен,
 * кладёт пользователя в request.user. Нужен для публичных эндпоинтов,
 * где ответ зависит от пользователя (isBooked, favorite и т. п.).
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) return true;

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(authorization.slice('Bearer '.length).trim());
      request.user = { id: payload.sub, email: payload.email };
    } catch {
      // Невалидный токен на публичном эндпоинте — просто считаем запрос анонимным.
    }
    return true;
  }
}
