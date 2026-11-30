import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { UserRole } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import { fail } from '../errors.js';
import type { AccessPayload, AuthUser } from './auth-user.js';
import { ROLES_KEY, type AuthenticatedRequest } from './current-user.decorator.js';

function bearer(request: AuthenticatedRequest) {
  const header = request.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null;
}

/**
 * Проверка прав по сценарию S-05: токен действителен → пользователь не заблокирован → роль разрешает действие.
 * Блокировка проверяется в базе на каждом запросе (FR-28), поэтому заблокированный сразу теряет доступ.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearer(request);
    if (!token) fail(401, 'AUTH_REQUIRED', 'Требуется вход');

    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token);
    } catch {
      fail(401, 'TOKEN_INVALID', 'Сессия истекла, войдите снова');
    }
    if (payload.typ !== 'access') fail(401, 'TOKEN_INVALID', 'Сессия истекла, войдите снова');

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true, isBlocked: true } });
    if (!user) fail(401, 'TOKEN_INVALID', 'Пользователь не найден');
    if (user.isBlocked) fail(403, 'USER_BLOCKED', 'Аккаунт заблокирован');

    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (roles?.length && !roles.includes(user.role)) fail(403, 'FORBIDDEN_ROLE', 'Недостаточно прав для этого действия');

    request.user = { id: user.id, role: user.role } satisfies AuthUser;
    return true;
  }
}

/** Публичные эндпоинты: если токен валиден, кладёт пользователя в запрос; иначе запрос анонимный. */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearer(request);
    if (!token) return true;
    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(token);
      if (payload.typ === 'access') request.user = { id: payload.sub, role: payload.role };
    } catch {
      // Невалидный токен на публичном эндпоинте — считаем запрос анонимным.
    }
    return true;
  }
}
