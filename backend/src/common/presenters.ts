import type { User } from '../generated/prisma/client.js';

/** Профиль для самого пользователя: только он видит свой телефон и email (NFR-07). */
export function presentMe(user: User, extra: { rating: number | null; gamesPlayed: number; hasCard: boolean }) {
  return {
    id: user.id,
    name: user.name,
    photoUrl: user.photoUrl,
    surname: user.surname,
    city: user.city,
    district: user.district,
    sports: user.sports,
    level: user.level,
    bio: user.bio,
    profileCompletedAt: user.profileCompletedAt,
    role: user.role,
    language: user.language,
    phone: user.phone,
    email: user.email,
    noShowCount: user.noShowCount,
    consentAt: user.consentAt,
    hasPayoutAccount: Boolean(user.payoutToken),
    ...extra,
  };
}

/** Публичный профиль участника: имя, фото, рейтинг — без телефона и email (NFR-07). */
export function presentPublicUser(user: Pick<User, 'id' | 'name' | 'photoUrl'>, rating: number | null = null) {
  return { id: user.id, name: user.name, photoUrl: user.photoUrl, rating };
}
