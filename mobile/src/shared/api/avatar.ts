import { Platform } from 'react-native';
import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';
import { API_URL, ApiError, api, getAccessToken } from './client';
import type { Me } from './types';

const MAX_SIZE = 5 * 1024 * 1024;
const PREFIX = '/api/users/avatars/';

export function avatarImageUri(photoUrl: string | null): string | null {
  if (!photoUrl) return null;

  if (/^https?:\/\/\S+$/i.test(photoUrl)) {
    return photoUrl;
  }

  if (!photoUrl.startsWith(PREFIX) || !API_URL) {
    return null;
  }

  return `${API_URL.replace(/\/api\/?$/, '')}${photoUrl}`;
}

async function performUpload(
  asset: ImagePickerAsset,
): Promise<Response> {
  if (!API_URL) {
    throw new ApiError(0, 'NO_API_URL', 'Адрес API не настроен');
  }

  const token = await getAccessToken();

  if (!token) {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      'Необходимо войти в аккаунт',
    );
  }

  const form = new FormData();

  if (Platform.OS === 'web') {
    if (!asset.file) {
      throw new ApiError(
        400,
        'AVATAR_FILE_MISSING',
        'Браузер не предоставил файл фотографии',
      );
    }

    if (asset.file.size > MAX_SIZE) {
      throw new ApiError(
        413,
        'AVATAR_TOO_LARGE',
        'Фотография превышает 5 МБ',
      );
    }

    form.append('file', asset.file, asset.file.name);
  } else {
    // Expo File uses the image picker's local file URI directly.
    // This avoids React Native's legacy { uri, name, type }
    // multipart representation.
    const file = new File(asset.uri);

    if (file.size > MAX_SIZE) {
      throw new ApiError(
        413,
        'AVATAR_TOO_LARGE',
        'Фотография превышает 5 МБ',
      );
    }

    form.append('file', file);
  }

  try {
    // Expo Fetch supports File + multipart FormData on mobile.
    // Do not set Content-Type manually: the boundary is generated.
    return await expoFetch(`${API_URL}/users/me/avatar`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: form,
    });
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : String(error);

    throw new ApiError(
      0,
      'AVATAR_UPLOAD_NETWORK',
      `Не удалось отправить фотографию: ${detail}`,
    );
  }
}

export async function uploadAvatar(
  asset: ImagePickerAsset,
): Promise<Me> {
  if (
    asset.fileSize !== undefined &&
    asset.fileSize > MAX_SIZE
  ) {
    throw new ApiError(
      413,
      'AVATAR_TOO_LARGE',
      'Фотография превышает 5 МБ',
    );
  }

  let response = await performUpload(asset);

  // Existing API client handles refresh token renewal.
  if (response.status === 401) {
    await api<Me>('/users/me');
    response = await performUpload(asset);
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = payload as {
      code?: string;
      message?: string | string[];
    } | null;

    const message = Array.isArray(error?.message)
      ? error.message.join('\n')
      : error?.message ?? `HTTP ${response.status}`;

    throw new ApiError(
      response.status,
      error?.code ?? `HTTP_${response.status}`,
      message,
    );
  }

  return payload as Me;
}

export function deleteAvatar(): Promise<Me> {
  return api<Me>('/users/me/avatar', {
    method: 'DELETE',
  });
}
