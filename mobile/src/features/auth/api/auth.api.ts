import { apiFetch, setAccessToken } from '@/shared/api/client';

export type SessionUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string | null;
  role: 'PLAYER' | 'LANDLORD';
  city: string | null;
  district: string | null;
  bio: string | null;
  avatarUrl: string | null;
  level: string | null;
  sports: string[];
};

type Session = { accessToken: string; user: SessionUser };

export async function register(input: { firstName: string; email: string; password: string }) {
  const session = await apiFetch<Session>('/auth/register', { method: 'POST', body: JSON.stringify(input) });
  await setAccessToken(session.accessToken);
  return session;
}

export async function login(input: { email: string; password: string }) {
  const session = await apiFetch<Session>('/auth/login', { method: 'POST', body: JSON.stringify(input) });
  await setAccessToken(session.accessToken);
  return session;
}

export function logout() {
  return setAccessToken(null);
}
