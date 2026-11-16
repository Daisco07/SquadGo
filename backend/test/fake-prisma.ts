/**
 * Минимальная in-memory замена PrismaService для unit-тестов сервисов.
 * Поддерживает только те вызовы, которые используют BookingsService и GamesService.
 */
type GameRow = {
  id: string;
  organizerId: string;
  venueId: string;
  startAt: Date;
  endAt: Date;
  seatsTotal: number;
  status: 'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED';
};

type BookingRow = { id: string; gameId: string; userId: string; status: 'ACTIVE' | 'CANCELLED' };

export function createFakePrisma(seed: { games: GameRow[]; bookings?: BookingRow[] }) {
  const games = new Map(seed.games.map((game) => [game.id, { ...game }]));
  const bookings: BookingRow[] = (seed.bookings ?? []).map((booking) => ({ ...booking }));
  let nextId = 1;

  const matches = (booking: BookingRow, where: Partial<BookingRow>) =>
    Object.entries(where).every(([key, value]) => booking[key as keyof BookingRow] === value);

  const client = {
    games,
    bookings,
    $queryRaw: async () => [],
    $transaction: async <T>(arg: ((tx: unknown) => Promise<T>) | Promise<unknown>[]) =>
      typeof arg === 'function' ? arg(client) : Promise.all(arg),
    game: {
      findUnique: async ({ where }: { where: { id: string } }) => games.get(where.id) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Partial<GameRow> }) => {
        const game = games.get(where.id)!;
        Object.assign(game, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)));
        return game;
      },
    },
    booking: {
      count: async ({ where }: { where: Partial<BookingRow> }) => bookings.filter((b) => matches(b, where)).length,
      findUnique: async ({ where }: { where: { gameId_userId: { gameId: string; userId: string } } }) =>
        bookings.find((b) => b.gameId === where.gameId_userId.gameId && b.userId === where.gameId_userId.userId) ?? null,
      create: async ({ data }: { data: { gameId: string; userId: string } }) => {
        const booking: BookingRow = { id: `b${nextId++}`, status: 'ACTIVE', ...data };
        bookings.push(booking);
        return booking;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<BookingRow> }) => {
        const booking = bookings.find((b) => b.id === where.id)!;
        Object.assign(booking, data);
        return booking;
      },
    },
  };

  return client;
}

export const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
