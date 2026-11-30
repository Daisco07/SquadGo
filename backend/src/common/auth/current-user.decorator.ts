import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from './auth-user.js';

export type AuthenticatedRequest = Request & { user?: AuthUser };

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.user) throw new Error('Authenticated user is missing from request');
  return request.user;
});

/** Пользователь, если он авторизован (вместе с OptionalJwtAuthGuard). */
export const OptionalUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | undefined => context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

export const ROLES_KEY = 'roles';
/** Ограничение доступа по роли (S-05 RBAC). Используется вместе с JwtAuthGuard. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
