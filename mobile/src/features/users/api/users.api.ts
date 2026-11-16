import { apiFetch } from '@/shared/api/client';
import type { SessionUser } from '@/features/auth/api/auth.api';

export function getMe() {
  return apiFetch<SessionUser>('/users/me');
}

export function updateMe(input: Partial<{
  firstName: string;
  lastName: string;
  role: 'PLAYER' | 'LANDLORD';
  city: string;
  district: string;
  bio: string;
  avatarUrl: string;
  level: string;
  sports: string[];
}>) {
  return apiFetch<SessionUser>('/users/me', { method: 'PATCH', body: JSON.stringify(input) });
}
