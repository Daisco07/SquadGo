import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

const ACCESS_KEY = 'squadgo.accessToken';
const REFRESH_KEY = 'squadgo.refreshToken';

/** Ошибка API: code — машиночитаемый код, по нему приложение показывает текст на выбранном языке. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function read(key: string) {
  if (Platform.OS === 'web') return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}

async function write(key: string, value: string | null) {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
    return;
  }
  // Токены — в защищённом хранилище устройства (неделя 9: «защищённое хранение токенов»).
  if (value) await SecureStore.setItemAsync(key, value);
  else await SecureStore.deleteItemAsync(key);
}

export const getAccessToken = () => read(ACCESS_KEY);

export async function saveTokens(tokens: { accessToken: string; refreshToken: string } | null) {
  await write(ACCESS_KEY, tokens?.accessToken ?? null);
  await write(REFRESH_KEY, tokens?.refreshToken ?? null);
}

export const getRefreshToken = () => read(REFRESH_KEY);

let refreshing: Promise<boolean> | null = null;

/** Обновление пары токенов; параллельные запросы ждут один и тот же refresh. */
async function refreshTokens(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = await read(REFRESH_KEY);
    if (!refreshToken) return false;
    const res = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) }).catch(() => null);
    if (!res?.ok) return false;
    const body = (await res.json()) as { accessToken: string; refreshToken: string };
    await saveTokens(body);
    return true;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

type Options = Omit<RequestInit, 'body'> & { body?: unknown; auth?: boolean };

export async function api<T>(path: string, options: Options = {}, retried = false): Promise<T> {
  if (!API_URL) throw new ApiError(0, 'NO_API_URL', 'EXPO_PUBLIC_API_URL не настроен');
  const token = options.auth === false ? null : await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Нет связи с сервером');
  }

  const payload = (await response.json().catch(() => null)) as { code?: string; message?: string | string[] } | null;
  if (response.ok) return payload as T;

  const code = payload?.code ?? (response.status === 400 ? 'VALIDATION' : `HTTP_${response.status}`);
  const message = Array.isArray(payload?.message) ? payload.message.join('\n') : (payload?.message ?? `HTTP ${response.status}`);

  if (response.status === 401 && token && !retried) {
    if (await refreshTokens()) return api<T>(path, options, true);
    await saveTokens(null);
    router.replace('/login' as Href);
  }
  if (code === 'USER_BLOCKED') {
    await saveTokens(null);
    router.replace('/blocked' as Href);
  }
  throw new ApiError(response.status, code, message);
}

export const qs = (params: Record<string, string | number | undefined | null>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return s ? `?${s}` : '';
};
