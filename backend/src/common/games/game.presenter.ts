/**
 * Общая логика представления игр для модулей games, bookings и favorites.
 *
 * Организатор всегда занимает одно место в игре, поэтому
 * seatsTaken = активные брони + 1.
 */

export const ORGANIZER_SEATS = 1;

export const gameInclude = {
  venue: true,
  organizer: { select: { id: true, firstName: true, lastName: true } },
  bookings: {
    where: { status: 'ACTIVE' as const },
    select: { id: true, userId: true },
  },
} as const;

/** include с избранным текущего пользователя (если он известен). */
export function gameIncludeFor(userId?: string) {
  return {
    ...gameInclude,
    favorites: {
      // Для анонимного запроса ничего не выбираем.
      where: userId ? { userId } : { id: { in: [] as string[] } },
      select: { id: true },
    },
  } as const;
}

export function seatsTaken(activeBookings: number) {
  return activeBookings + ORGANIZER_SEATS;
}

/** Статус игры после изменения числа броней или мест (для OPEN/FULL). */
export function seatStatus(activeBookings: number, seatsTotal: number): 'OPEN' | 'FULL' {
  return seatsTaken(activeBookings) >= seatsTotal ? 'FULL' : 'OPEN';
}

type GameWithRelations = {
  id: string;
  organizerId: string;
  sport: string;
  title: string;
  startAt: Date;
  endAt: Date;
  level: string;
  pricePerSeat: number;
  seatsTotal: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  venue: { id: string; name: string; city: string; district: string; address: string };
  organizer: { id: string; firstName: string; lastName: string | null };
  bookings: Array<{ id: string; userId: string }>;
  favorites?: Array<{ id: string }>;
};

export function toGameDto(game: GameWithRelations, userId?: string) {
  return {
    id: game.id,
    sport: game.sport,
    title: game.title,
    startAt: game.startAt,
    endAt: game.endAt,
    level: game.level,
    pricePerSeat: game.pricePerSeat,
    seatsTaken: seatsTaken(game.bookings.length),
    seatsTotal: game.seatsTotal,
    status: game.status,
    venue: game.venue,
    organizer: game.organizer,
    isOrganizer: userId ? game.organizerId === userId : false,
    isBooked: userId ? game.bookings.some((booking) => booking.userId === userId) : false,
    favorite: userId ? (game.favorites?.length ?? 0) > 0 : false,
    createdAt: game.createdAt,
    updatedAt: game.updatedAt,
  };
}
