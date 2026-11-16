import { useCallback } from 'react';
import { Alert } from 'react-native';
import { bookGame, cancelBooking } from '@/features/bookings/api/bookings.api';
import { addFavorite, removeFavorite } from '@/features/favorites/api/favorites.api';
import type { Game } from '@/shared/types/game';

const message = (error: unknown) => (error instanceof Error ? error.message : 'Неизвестная ошибка');

/** Действия с игрой (бронь, отмена, избранное) с обработкой ошибок и перезагрузкой данных. */
export function useGameActions(reload: () => Promise<void> | void) {
  const join = useCallback(async (game: Game) => {
    try {
      await bookGame(game.id);
      Alert.alert('Готово', 'Место забронировано');
      await reload();
    } catch (error) {
      Alert.alert('Не удалось забронировать', message(error));
    }
  }, [reload]);

  const cancel = useCallback((game: Game) => {
    Alert.alert('Отменить бронь?', game.title, [
      { text: 'Нет', style: 'cancel' },
      {
        text: 'Отменить бронь',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await cancelBooking(game.id);
              await reload();
            } catch (error) {
              Alert.alert('Не удалось отменить бронь', message(error));
            }
          })();
        },
      },
    ]);
  }, [reload]);

  const toggleFavorite = useCallback(async (game: Game) => {
    try {
      if (game.favorite) await removeFavorite(game.id);
      else await addFavorite(game.id);
      await reload();
    } catch (error) {
      Alert.alert('Не удалось обновить избранное', message(error));
    }
  }, [reload]);

  return { join, cancel, toggleFavorite };
}
