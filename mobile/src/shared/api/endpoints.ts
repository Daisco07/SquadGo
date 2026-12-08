import { api, qs } from './client';
import type {
  FriendLists, FriendState,
  City,
  District,
  AdminOperation, AdminStats, AdminUser, AppNotification, AvailableSlot, Card, ChatMessage, Complaint, Dict, Game, Lang, Me,
  MyVenue, Operation, Participant, Payouts, RatingCandidates, Role, Session, Setting, Venue, VenueSlot,
} from './types';

type Profile = {
  name: string;
  surname?: string;
  city?: string;
  district?: string;
  sports?: string[];
  level?: 'BEGINNER' | 'AMATEUR' | 'ADVANCED' | 'PRO';
  bio?: string;
  role: Exclude<Role, 'ADMIN'>;
  language: Lang;
  consent: true;
};

/** Методы API (неделя 9, слайд «Основные методы API»). */
export const Api = {
  // Вход и регистрация (UC-01, S-01)
  smsRequest: (phone: string) => api<{ sent: true; resendInSec: number; expiresInSec: number;  devCode?: string }>('/auth/sms/request', { method: 'POST', body: { phone }, auth: false }),
  smsVerify: (phone: string, code: string) =>
    api<({ status: 'signed_in' } & Session) | { status: 'registration_required'; registrationToken: string }>('/auth/sms/verify', { method: 'POST', body: { phone, code }, auth: false }),
  smsRegister: (registrationToken: string, profile: Profile) => api<Session>('/auth/sms/register', { method: 'POST', body: { registrationToken, ...profile }, auth: false }),
  emailCodeRequest: (email: string, flow?: 'login' | 'register') => api<{ message: string; expiresInSeconds: number; resendAfterSeconds: number }>('/auth/email/request', { method: 'POST', body: { email, flow }, auth: false }),
  emailCodeVerify: (email: string, code: string) => api<({ registrationRequired: false } & Session) | { registrationRequired: true; registrationToken: string }>('/auth/email/verify', { method: 'POST', body: { email, code }, auth: false }),
  emailCodeComplete: (registrationToken: string, profile: Profile) => api<Session>('/auth/email/complete-registration', { method: 'POST', body: { registrationToken, ...profile }, auth: false }),
  emailRegister: (email: string, password: string, profile: Profile) => api<Session>('/auth/email/register', { method: 'POST', body: { email, password, ...profile }, auth: false }),
  emailLogin: (email: string, password: string) => api<Session>('/auth/email/login', { method: 'POST', body: { email, password }, auth: false }),
  logout: (refreshToken: string) => api<{ success: true }>('/auth/logout', { method: 'POST', body: { refreshToken }, auth: false }),

  // Профиль
  me: () => api<Me>('/users/me'),
  updateMe: (body: Partial<{ name: string; surname: string; city: string; district: string; sports: string[]; level: 'BEGINNER' | 'AMATEUR' | 'ADVANCED' | 'PRO'; bio: string; language: Lang }>) => api<Me>('/users/me', { method: 'PATCH', body }),
  changeRole: (role: Exclude<Role, 'ADMIN'>) => api<Me>('/users/me/role', { method: 'PUT', body: { role } }),
  publicUser: (id: number) => api<{ id: number; name: string; photoUrl: string | null; rating: number | null; noShowCount: number; gamesPlayed: number; role: Role }>(`/users/${id}`),
  registerDevice: (pushToken: string, platform: 'ios' | 'android') => api('/users/me/devices', { method: 'POST', body: { pushToken, platform } }),
  dictionaries: () => api<{ cities: City[]; districts: District[]; sports: Dict[] }>('/dictionaries', { auth: false }),

  // Друзья
  friends: () => api<FriendLists>('/friends'),
  friendStatus: (id: number) =>
    api<{ status: FriendState }>(`/friends/${id}`),
  friendRequest: (id: number) =>
    api<{ status: FriendState }>(`/friends/${id}/request`, {
      method: 'POST',
    }),
  friendAccept: (id: number) =>
    api<{ status: FriendState }>(`/friends/${id}/accept`, {
      method: 'POST',
    }),
  friendRemove: (id: number) =>
    api<{ removed: boolean }>(`/friends/${id}`, {
      method: 'DELETE',
    }),

  friendInvite: (gameId: number, userId: number) =>
    api<{ status: 'SENT' | 'ALREADY_INVITED' }>(
      `/friends/invite/${gameId}/${userId}`,
      { method: 'POST' },
    ),

  // Карты (S-02): номер и CVV уходят в форму шлюза, приложение получает токен
  cards: () => api<Card[]>('/users/me/cards'),
  tokenizeCard: (number: string, expMonth: number, expYear: number, cvc: string) =>
    api<{ token: string; last4: string }>('/test-gateway/tokenize', { method: 'POST', body: { number, expMonth, expYear, cvc }, auth: false }),
  attachCard: (cardToken: string) => api<Card>('/users/me/cards', { method: 'POST', body: { cardToken } }),
  makePrimary: (id: number) => api(`/users/me/cards/${id}/primary`, { method: 'PUT' }),
  detachCard: (id: number) => api(`/users/me/cards/${id}`, { method: 'DELETE' }),

  // Игры (/matches)
  games: (f: { sportId?: number; city?: string; districtId?: number; date?: string; priceMin?: number; priceMax?: number }) => api<Game[]>(`/matches${qs(f)}`),
  myGames: () => api<Game[]>('/matches/mine'),
  game: (id: number) => api<Game>(`/matches/${id}`),
  participants: (id: number) => api<Participant[]>(`/matches/${id}/participants`),
  createGame: (body: { venueSlotId: number; sportId: number; seatsTotal: number; minPlayers: number; pricePerSeat: number }) => api<Game>('/matches', { method: 'POST', body }),
  cancelGame: (id: number) => api<Game>(`/matches/${id}`, { method: 'DELETE' }),
  book: (id: number) => api<Game>(`/matches/${id}/book`, { method: 'POST' }),
  cancelBooking: (id: number) => api<Game>(`/matches/${id}/book`, { method: 'DELETE' }),
  kick: (id: number, userId: number) => api<Participant[]>(`/matches/${id}/kick/${userId}`, { method: 'POST' }),
  attendance: (id: number, items: Array<{ playerId: number; attended: boolean }>) => api<Participant[]>(`/matches/${id}/attendance`, { method: 'POST', body: { items } }),
  ratingCandidates: (id: number) => api<RatingCandidates>(`/matches/${id}/ratings`),
  rate: (id: number, ratedId: number, score: number) => api<RatingCandidates>(`/matches/${id}/ratings`, { method: 'POST', body: { ratedId, score } }),
  operations: (id: number) => api<Operation[]>(`/matches/${id}/operations`),
  messages: (id: number) => api<ChatMessage[]>(`/matches/${id}/messages`),
  sendMessage: (id: number, text: string) => api<ChatMessage>(`/matches/${id}/messages`, { method: 'POST', body: { text } }),
  availableSlots: (f: { date?: string; city?: string; districtId?: number }) => api<AvailableSlot[]>(`/slots/available${qs(f)}`),

  // Уведомления и жалобы
  notifications: () => api<AppNotification[]>('/notifications'),
  complain: (body: { targetUserId?: number; targetMessageId?: number; targetGameId?: number; reason: string }) => api<{ id: number }>('/complaints', { method: 'POST', body }),

  // Public venue catalog, independent from existing matches.
  publicVenues: (filters: { city?: string; districtId?: number } = {}) =>
    api<Venue[]>(`/venues${qs(filters)}`, { auth: false }),
  // Арендодатель
  myVenues: () => api<MyVenue[]>('/venues/mine'),
  venue: (id: number) => api<Venue>(`/venues/${id}`),
  createVenue: (body: { name: string; address: string; districtId: number }) => api<Venue>('/venues', { method: 'POST', body }),
  deleteVenue: (id: number) => api<{ success: true; withdrawnSlots: number }>(`/venues/${id}`, { method: 'DELETE' }),
  updateVenue: (id: number, body: Partial<{ name: string; address: string; districtId: number }>) => api<Venue>(`/venues/${id}`, { method: 'PATCH', body }),
  venueSlots: (id: number, f: { date?: string; days?: number }) => api<VenueSlot[]>(`/venues/${id}/slots${qs(f)}`),
  publishSlot: (id: number, body: { startTime: string; endTime: string; pricePerHour: number }) => api<VenueSlot>(`/venues/${id}/slots`, { method: 'POST', body }),
  withdrawSlot: (slotId: number) => api<{ success: true; cancelledGameId: number | null }>(`/slots/${slotId}`, { method: 'DELETE' }),
  payouts: () => api<Payouts>('/venues/mine/payouts'),
  payoutAccount: (iban: string) => api('/users/me/payout-account', { method: 'PUT', body: { iban } }),

  // Администратор
  adminStats: () => api<AdminStats>('/admin/stats'),
  adminComplaints: (status: 'NEW' | 'RESOLVED' | 'ALL') => api<Complaint[]>(`/admin/complaints${qs({ status })}`),
  adminComplaint: (id: number) => api<Complaint>(`/admin/complaints/${id}`),
  adminResolve: (id: number, action: 'block' | 'hide_message' | 'cancel_game' | 'dismiss') => api<Complaint>(`/admin/complaints/${id}/resolve`, { method: 'POST', body: { action } }),
  adminUsers: (q?: string) => api<AdminUser[]>(`/admin/users${qs({ q })}`),
  adminBlock: (id: number) => api(`/admin/users/${id}/block`, { method: 'POST' }),
  adminUnblock: (id: number) => api(`/admin/users/${id}/unblock`, { method: 'POST' }),
  adminGames: (status?: string) => api<Game[]>(`/admin/games${qs({ status })}`),
  adminCancelGame: (id: number) => api(`/admin/games/${id}`, { method: 'DELETE' }),
  adminOperations: (f: { gameId?: number; bookingId?: number }) => api<AdminOperation[]>(`/admin/operations${qs(f)}`),
  adminSettings: () => api<Setting[]>('/admin/settings'),
  adminUpdateSetting: (key: string, value: string) => api<Setting[]>(`/admin/settings/${key}`, { method: 'PUT', body: { value } }),
};
