import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { Config } from '@/shared/constants/config';

const TOKEN_KEY = 'squadgo.accessToken';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function setAccessToken(token: string | null) {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;

    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
    return;
  }

  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function getAccessToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(TOKEN_KEY);
  }

  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!Config.apiUrl) throw new ApiError(0, 'EXPO_PUBLIC_API_URL is not configured');

  const token = await getAccessToken();
  const response = await fetch(`${Config.apiUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    if (response.status === 401 && token) {
      // Токен истёк или недействителен — сбрасываем сессию и возвращаем на вход.
      await setAccessToken(null);
      router.replace('/(auth)/login' as Href);
    }

    const message = typeof payload === 'object' && payload && 'message' in payload
      ? String((payload as { message: unknown }).message)
      : `HTTP ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return payload as T;
}
