import type { Game, Named } from '@/shared/api/types';
import { useI18n } from '@/shared/i18n';

export type Tone = 'info' | 'warning' | 'danger' | 'success';

/** Название игры не хранится: «вид спорта · площадка» на текущем языке (прототип недели 10). */
export const gameTitle = (g: Pick<Game, 'sport' | 'venue'>, name: (v: Named) => string) => `${name(g.sport)} · ${g.venue.name}`;

/** Цвет статуса по дизайн-системе: синий — свободно, оранжевый — мало мест, красный — нет мест / отмена. */
export function statusTone(g: Game): Tone {
  if (g.status === 'CANCELLED') return 'danger';
  if (g.status === 'FULL' || g.status === 'COMPLETED') return 'success';
  if (g.seatsFree === 0) return 'danger';
  if (g.seatsFree <= 2) return 'warning';
  return 'info';
}

export function useGameStatus(g: Game) {
  const { t } = useI18n();
  if (g.status === 'CANCELLED') return t.game.statusCancelled;
  if (g.status === 'COMPLETED') return t.game.statusCompleted;
  if (g.status === 'FULL') return t.game.statusFull;
  if (g.seatsFree > 0 && g.seatsFree <= 2) return t.game.fewLeft(g.seatsFree);
  return t.game.free(g.seatsFree);
}

/** Активная бронь («Заморожен» или «Оплачен»). */
export const hasActiveBooking = (g: Game) => g.myBooking?.status === 'HELD' || g.myBooking?.status === 'PAID';
