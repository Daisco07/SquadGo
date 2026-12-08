/** Типы ответов API SquadGo (бэкенд — модель данных недели 8). */

export type Role = 'PLAYER' | 'LANDLORD' | 'ADMIN';
export type Lang = 'ru' | 'kk';
export type GameStatus = 'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED';
export type BookingStatus = 'HELD' | 'PAID' | 'CANCELLED' | 'REFUNDED';
export type SlotStatus = 'PUBLISHED' | 'BLOCKED' | 'WITHDRAWN';

export type Named = { nameRu: string; nameKk: string };
export type Dict = Named & { id: number };
/** Район города: город хранится в районе (cityRu / cityKk). */
export type District = Dict & { cityRu: string; cityKk: string };
/** Город из справочника: key — название на русском, по нему фильтрует API. */
export type City = Named & { key: string };

export type Me = {
  id: number;
  name: string;
  photoUrl: string | null;
  surname: string | null;
  city: string | null;
  district: string | null;
  sports: string[];
  level: string | null;
  bio: string | null;
  profileCompletedAt: string | null;
  role: Role;
  language: Lang;
  phone: string | null;
  email: string | null;
  noShowCount: number;
  consentAt: string | null;
  hasPayoutAccount: boolean;
  rating: number | null;
  gamesPlayed: number;
  hasCard: boolean;
};

export type Session = { accessToken: string; refreshToken: string; user: Me };

export type PublicUser = { id: number; name: string; photoUrl: string | null; rating: number | null };

export type Venue = { id: number; name: string; address: string; ownerId: number; district: District };

export type Game = {
  id: number;
  sport: Dict;
  venue: { id: number; name: string; address: string; district: District };
  venueSlotId: number;
  startTime: string;
  endTime: string;
  seatsTotal: number;
  minPlayers: number;
  seatsTaken: number;
  seatsFree: number;
  pricePerSeat: number;
  status: GameStatus;
  cancelReason: string | null;
  organizer: PublicUser;
  isOrganizer: boolean;
  myBooking: { id: number; status: BookingStatus; cancelReason: string | null; attended: boolean | null } | null;
  canChat: boolean;
  isExcluded: boolean;
};

export type Participant = PublicUser & { isOrganizer: boolean; bookingStatus?: BookingStatus; attended?: boolean | null };

export type FriendState =
  | 'NONE'
  | 'PENDING_IN'
  | 'PENDING_OUT'
  | 'ACCEPTED';

export type FriendEntry = {
  relationId: number;
  status: Exclude<FriendState, 'NONE'>;
  createdAt: string;
  user: PublicUser;
};

export type FriendLists = {
  friends: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
};

export type Card = { id: number; last4: string; primary: boolean };

export type Operation = { type: 'HOLD' | 'CAPTURE' | 'VOID' | 'REFUND' | 'PAYOUT'; status: 'SUCCESS' | 'ERROR'; amount: number; createdAt: string };

export type ChatMessage = { id: number; gameId: number; text: string; sentAt: string; author: PublicUser & { isOrganizer: boolean } };

export type AppNotification = {
  id: number;
  type: string;
  title: string;
  text: string;
  sentAt: string;
  game: { id: number; sport: Named; venue: string; startTime: string } | null;
};

export type AvailableSlot = { id: number; startTime: string; endTime: string; pricePerHour: number; rentTotal: number; venue: Venue };

export type VenueSlot = {
  id: number;
  startTime: string;
  endTime: string;
  pricePerHour: number;
  status: SlotStatus;
  game: { id: number; status: GameStatus; sport: Named; seatsTotal: number; seatsTaken: number; pricePerSeat: number } | null;
};

export type MyVenue = Venue & { freeSlots: number; bookedSlots: number };

export type PayoutRow = {
  id: number;
  status: 'PENDING' | 'PAID' | 'ERROR';
  grossAmount: number;
  commissionAmount: number;
  payoutAmount: number;
  paidAt: string | null;
  game: { id: number; sport: Named; venue: string; startTime: string };
};

export type Payouts = {
  commissionPercent: number;
  payouts: PayoutRow[];
  upcoming: Array<{ game: PayoutRow['game']; grossAmount: number; commissionAmount: number; payoutAmount: number }>;
};

export type RatingCandidates = { gameStatus: GameStatus; windowEndsAt: string; players: Array<PublicUser & { myScore: number | null }> };

export type Complaint = {
  id: number;
  status: 'NEW' | 'RESOLVED';
  reason: string;
  createdAt: string;
  author: PublicUser;
  targetType: 'user' | 'message' | 'game';
  targetUser: (PublicUser & { isBlocked: boolean }) | null;
  targetMessage: { id: number; text: string; gameId: number; isHidden: boolean; sentAt: string; author: PublicUser & { isBlocked: boolean } } | null;
  targetGame: Game | null;
  resolvedBy: { id: number; name: string } | null;
  context?: Array<{ id: number; text: string; isHidden: boolean; sentAt: string; author: PublicUser }>;
};

export type AdminUser = { id: number; name: string; role: Role; phone: string | null; email: string | null; isBlocked: boolean; noShowCount: number; createdAt: string };
export type AdminOperation = { id: number; bookingId: number | null; payoutId: number | null; type: Operation['type']; status: Operation['status']; amount: number; idempotencyKey: string; gatewayResponse: string | null; createdAt: string };
export type Setting = { key: string; value: string; description: string };
export type AdminStats = { newComplaints: number; users: number; blocked: number; openGames: number; fullGames: number; operations: number };
