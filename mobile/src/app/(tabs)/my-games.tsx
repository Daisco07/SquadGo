import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { getMyGames } from '@/features/bookings';
import { GameCard, useGameActions } from '@/features/games';
import { Screen } from '@/shared/components';
import type { Game } from '@/shared/types/game';
import { Colors, Typography } from '@/theme';

export default function MyGamesScreen() {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setGames(await getMyGames());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить игры');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const { cancel, toggleFavorite } = useGameActions(load);

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.heading}><Text style={styles.title}>Мои игры</Text><Text style={styles.subtitle}>Матчи, где у тебя есть активная бронь.</Text></View>
      {loading
        ? <ActivityIndicator color={Colors.primary} />
        : error
          ? <Text style={styles.error}>{error}</Text>
          : games.length
            ? games.map((game) => (
              <GameCard
                key={game.id}
                game={{ ...game, statusLabel: 'Место забронировано', statusTone: 'success' }}
                onPress={() => router.push(`/games/${game.id}` as Href)}
                onCancel={() => cancel(game)}
                onFavorite={() => void toggleFavorite(game)}
              />
            ))
            : <Text style={styles.empty}>Активных бронирований пока нет.</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { padding: 20, gap: 20, paddingBottom: 32 }, heading: { gap: 6 }, title: { ...Typography.h1, color: Colors.text }, subtitle: { ...Typography.body, color: Colors.textSecondary }, empty: { ...Typography.body, color: Colors.textSecondary, textAlign: 'center', marginTop: 24 }, error: { ...Typography.body, color: Colors.danger, textAlign: 'center', marginTop: 24 } });
