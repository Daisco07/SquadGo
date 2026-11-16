import { apiFetch } from '@/shared/api/client';
import { mapApiGame, type ApiGame } from '@/features/games/api/games.api';

export async function getFavorites() {
  return (await apiFetch<ApiGame[]>('/favorites')).map(mapApiGame);
}

export function addFavorite(gameId: string) {
  return apiFetch<{ success: true }>(`/favorites/${gameId}`, { method: 'POST' });
}

export function removeFavorite(gameId: string) {
  return apiFetch<{ success: true }>(`/favorites/${gameId}`, { method: 'DELETE' });
}
