import { apiFetch } from '@/shared/api/client';
import type { Game, GameStatusTone } from '@/shared/types/game';

export type ApiGame = {
  id: string;
  sport: string;
  title: string;
  startAt: string;
  endAt: string;
  level: string;
  pricePerSeat: number;
  seatsTaken: number;
  seatsTotal: number;
  status: 'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED';
  favorite?: boolean;
  isBooked?: boolean;
  isOrganizer?: boolean;
  venue: { id: string; name: string; city: string; district: string; address: string };
};

export type CreateGameInput = {
  venueId: string;
  sport: string;
  title: string;
  startAt: string;
  endAt: string;
  level: string;
  pricePerSeat: number;
  seatsTotal: number;
};

const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const weekdays = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const two = (n: number) => String(n).padStart(2, '0');

export function pluralize(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function mapApiGame(game: ApiGame): Game {
  const start = new Date(game.startAt);
  const end = new Date(game.endAt);
  const free = Math.max(0, game.seatsTotal - game.seatsTaken);
  const closed = game.status === 'CANCELLED' || game.status === 'COMPLETED';
  const statusTone: GameStatusTone = game.status === 'FULL' || closed ? 'success' : free <= 2 ? 'warning' : 'available';
  const statusLabel = game.status === 'CANCELLED'
    ? 'Игра отменена'
    : game.status === 'COMPLETED'
      ? 'Игра завершена'
      : game.status === 'FULL'
        ? 'Состав набран'
        : `Осталось ${free} ${pluralize(free, 'место', 'места', 'мест')}`;

  return {
    id: game.id,
    sport: game.sport,
    title: game.title,
    venue: game.venue.name,
    district: game.venue.district,
    city: game.venue.city,
    date: `${start.getDate()} ${months[start.getMonth()]}, ${weekdays[start.getDay()]}`,
    time: `${two(start.getHours())}:${two(start.getMinutes())}–${two(end.getHours())}:${two(end.getMinutes())}`,
    level: game.level,
    pricePerSeat: game.pricePerSeat,
    seatsTaken: game.seatsTaken,
    seatsTotal: game.seatsTotal,
    statusLabel,
    statusTone,
    closed,
    full: game.status === 'FULL' || free === 0,
    favorite: game.favorite ?? false,
    isBooked: game.isBooked ?? false,
    isOrganizer: game.isOrganizer ?? false,
  };
}

export async function getGames({ limit = 50, offset = 0 } = {}) {
  return (await apiFetch<ApiGame[]>(`/games?limit=${limit}&offset=${offset}`)).map(mapApiGame);
}

export async function getGame(id: string) {
  return mapApiGame(await apiFetch<ApiGame>(`/games/${id}`));
}

export async function createGame(input: CreateGameInput) {
  return mapApiGame(await apiFetch<ApiGame>('/games', { method: 'POST', body: JSON.stringify(input) }));
}
