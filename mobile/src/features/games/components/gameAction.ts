import type { Game } from '@/shared/types/game';

export type GameAction =
  | { kind: 'join'; title: string }
  | { kind: 'cancel'; title: string }
  | { kind: 'none'; title: string };

/** Какую кнопку показать пользователю для игры. */
export function gameAction(game: Game): GameAction {
  if (game.isOrganizer) return { kind: 'none', title: 'Вы организатор' };
  if (game.closed) return { kind: 'none', title: game.statusLabel };
  if (game.isBooked) return { kind: 'cancel', title: 'Отменить бронь' };
  if (game.full) return { kind: 'none', title: 'Состав набран' };
  return { kind: 'join', title: 'Занять место' };
}
