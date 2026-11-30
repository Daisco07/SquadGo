import type { Prisma } from '../../generated/prisma/client.js';
import { money } from '../../common/money.js';
import { presentPublicUser } from '../../common/presenters.js';

/** Брони, которые занимают место: «Заморожен» и «Оплачен». */
export const ACTIVE_BOOKING = ['HELD', 'PAID'] as const;
export const RESERVED_BOOKING = ['PENDING', 'HELD', 'PAID'] as const;

export const gameInclude = {
  sport: true,
  organizer: { select: { id: true, name: true, photoUrl: true } },
  venueSlot: { include: { venue: { include: { district: true } } } },
  bookings: { select: { id: true, playerId: true, status: true, cancelReason: true, attended: true } },
} satisfies Prisma.GameInclude;

export type GameRow = Prisma.GameGetPayload<{ include: typeof gameInclude }>;

/**
 * Карточка игры. Название не хранится (его нет в модели данных): приложение собирает его
 * из вида спорта и площадки на нужном языке (прототип недели 10). Свободные места вычисляются.
 */
export function presentGame(game: GameRow, viewerId?: number, organizerRating: number | null = null) {
  const active = game.bookings.filter((b) => (RESERVED_BOOKING as readonly string[]).includes(b.status));
  const mine = viewerId ? game.bookings.find((b) => b.playerId === viewerId) : undefined;
  const { venue } = game.venueSlot;
  return {
    id: game.id,
    sport: { id: game.sport.id, nameRu: game.sport.nameRu, nameKk: game.sport.nameKk },
    venue: {
      id: venue.id,
      name: venue.name,
      address: venue.address,
      district: { id: venue.district.id, cityRu: venue.district.cityRu, cityKk: venue.district.cityKk, nameRu: venue.district.nameRu, nameKk: venue.district.nameKk },
    },
    venueSlotId: game.venueSlotId,
    startTime: game.venueSlot.startTime,
    endTime: game.venueSlot.endTime,
    seatsTotal: game.seatsTotal,
    minPlayers: game.minPlayers,
    seatsTaken: active.length,
    seatsFree: Math.max(0, game.seatsTotal - active.length),
    pricePerSeat: money(game.pricePerSeat),
    status: game.status,
    cancelReason: game.cancelReason,
    organizer: presentPublicUser(game.organizer, organizerRating),
    isOrganizer: viewerId === game.organizerId,
    myBooking: mine ? { id: mine.id, status: mine.status, cancelReason: mine.cancelReason, attended: mine.attended } : null,
    // Чат доступен только с бронью «Заморожен» или «Оплачен» (FR-09).
    canChat: Boolean(mine && (ACTIVE_BOOKING as readonly string[]).includes(mine.status)),
    isExcluded: mine?.status === 'CANCELLED' && mine.cancelReason === 'excluded',
    createdAt: game.createdAt,
  };
}
