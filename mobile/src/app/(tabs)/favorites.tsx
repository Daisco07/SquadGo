import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { getFavorites } from '@/features/favorites';
import { GameCard, useGameActions } from '@/features/games';
import { Screen } from '@/shared/components';
import type { Game } from '@/shared/types/game';
import { Colors, Typography } from '@/theme';

export default function FavoritesScreen() {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setGames(await getFavorites());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить избранное');
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const { join, cancel, toggleFavorite } = useGameActions(load);

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.heading}><Text style={styles.title}>Избранное</Text><Text style={styles.subtitle}>Матчи, которые ты сохранил.</Text></View>
      {loading
        ? <ActivityIndicator color={Colors.primary} />
        : error
          ? <Text style={styles.error}>{error}</Text>
          : games.length
            ? games.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                onPress={() => router.push(`/games/${game.id}` as Href)}
                onJoin={() => void join(game)}
                onCancel={() => cancel(game)}
                onFavorite={() => void toggleFavorite(game)}
              />
            ))
            : <Text style={styles.empty}>Избранных матчей пока нет.</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { padding: 20, gap: 16, paddingBottom: 32 }, heading: { gap: 6, marginBottom: 8 }, title: { ...Typography.h1, color: Colors.text }, subtitle: { ...Typography.body, color: Colors.textSecondary }, empty: { ...Typography.body, color: Colors.textSecondary, textAlign: 'center', marginTop: 24 }, error: { ...Typography.body, color: Colors.danger, textAlign: 'center', marginTop: 24 } });
