import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { FeedHeader, GameCard, getGames, pluralize, useGameActions } from '@/features/games';
import { Screen } from '@/shared/components';
import type { Game } from '@/shared/types/game';
import { Button } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

export default function GamesScreen() {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setGames(await getGames());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить матчи');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const { join, cancel, toggleFavorite } = useGameActions(load);

  return (
    <Screen>
      <FlatList
        data={games}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { setLoading(true); void load(); }} />}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <>
            <FeedHeader />
            <View style={styles.create}>
              <Button title="Создать игру" variant="secondary" onPress={() => router.push('/games/create' as Href)} />
            </View>
            <View style={styles.results}>
              <Text style={styles.resultsTitle}>{games.length} {pluralize(games.length, 'матч', 'матча', 'матчей')} рядом</Text>
              {error ? <Text style={styles.resultsMeta}>API недоступен</Text> : null}
            </View>
            {error ? <Text style={styles.error}>{error}{'\n'}Проверь EXPO_PUBLIC_API_URL и запущен ли backend.</Text> : null}
          </>
        }
        renderItem={({ item }) => (
          <View style={styles.cardWrap}>
            <GameCard
              game={item}
              onPress={() => router.push(`/games/${item.id}` as Href)}
              onJoin={() => void join(item)}
              onCancel={() => cancel(item)}
              onFavorite={() => void toggleFavorite(item)}
            />
          </View>
        )}
        ListEmptyComponent={!loading && !error ? <Text style={styles.empty}>Подходящих матчей пока нет.</Text> : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 24 }, create: { paddingHorizontal: 20, marginBottom: 16 }, results: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 16 },
  resultsTitle: { fontSize: 14, fontWeight: '600', color: Colors.text }, resultsMeta: { ...Typography.label, color: Colors.danger }, cardWrap: { paddingHorizontal: 20, marginBottom: 16 },
  error: { ...Typography.caption, color: Colors.danger, paddingHorizontal: 20, marginBottom: 16 }, empty: { ...Typography.body, color: Colors.textSecondary, padding: 20, textAlign: 'center' },
});
