import type { UserRole } from '../../generated/prisma/client.js';

/** Пользователь запроса после проверки access-токена и статуса блокировки. */
export type AuthUser = {
  id: number;
  role: UserRole;
};

/** Полезная нагрузка access-токена. */
export type AccessPayload = {
  sub: number;
  role: UserRole;
  typ: 'access';
};
