import { apiFetch } from '@/shared/api/client';
import { mapApiGame, type ApiGame } from '@/features/games/api/games.api';

export function bookGame(gameId: string) {
  return apiFetch<{ id: string; seatsTaken: number; seatsTotal: number }>(`/bookings/${gameId}`, { method: 'POST' });
}

export function cancelBooking(gameId: string) {
  return apiFetch<{ success: true }>(`/bookings/${gameId}`, { method: 'DELETE' });
}

export async function getMyGames() {
  const rows = await apiFetch<Array<{ booking: unknown; game: ApiGame }>>('/bookings/me/games');
  return rows.map((row) => mapApiGame(row.game));
}
