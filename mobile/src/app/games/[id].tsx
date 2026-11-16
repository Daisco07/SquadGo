import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { GameProgress, formatPrice, gameAction, getGame, useGameActions } from '@/features/games';
import { Screen } from '@/shared/components';
import type { Game } from '@/shared/types/game';
import { Button, Chip, Icon, IconButton } from '@/shared/ui';
import { Colors, Radius, Typography } from '@/theme';

export default function GameDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      setGame(await getGame(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);
  const { join, cancel, toggleFavorite } = useGameActions(load);

  if (loading) return <Screen contentStyle={styles.center}><ActivityIndicator color={Colors.primary} /></Screen>;
  if (!game) return <Screen contentStyle={styles.center}><Text style={styles.title}>Игра не найдена</Text>{error ? <Text style={styles.meta}>{error}</Text> : null}</Screen>;

  const action = gameAction(game);

  return (
    <Screen scroll contentStyle={styles.container}>
      <View style={styles.topRow}>
        <Chip label={game.sport} compact />
        <IconButton icon="heart" active={game.favorite} accessibilityLabel={game.favorite ? 'Убрать из избранного' : 'Добавить в избранное'} onPress={() => void toggleFavorite(game)} />
      </View>
      <Text style={styles.title}>{game.title}</Text>
      <View style={styles.metaRow}><Icon name="calendar-days" size={16} /><Text style={styles.metaStrong}>{game.date} · {game.time}</Text></View>
      <View style={styles.metaRow}><Icon name="map-pin" size={16} /><View><Text style={styles.venue}>{game.venue}</Text><Text style={styles.meta}>{game.district} · {game.city}</Text></View></View>
      <View style={styles.card}>
        <View style={styles.row}><Text style={styles.label}>Статус</Text><Text style={styles.value}>{game.isBooked ? 'Место забронировано' : game.statusLabel}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Уровень</Text><Text style={styles.value}>{game.level}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Состав</Text><Text style={styles.value}>{game.seatsTaken} / {game.seatsTotal}</Text></View>
        <GameProgress taken={game.seatsTaken} total={game.seatsTotal} tone={game.statusTone} />
        <View style={styles.row}><Text style={styles.label}>Цена за место</Text><Text style={styles.value}>{formatPrice(game.pricePerSeat)}</Text></View>
      </View>
      <Button
        title={action.title}
        variant={action.kind === 'cancel' ? 'danger' : 'primary'}
        disabled={action.kind === 'none'}
        onPress={() => {
          if (action.kind === 'join') void join(game);
          if (action.kind === 'cancel') cancel(game);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, paddingBottom: 32 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }, title: { ...Typography.h1, color: Colors.text },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, metaStrong: { ...Typography.bodyMedium, color: Colors.text }, venue: { ...Typography.bodyMedium, color: Colors.text }, meta: { ...Typography.label, color: Colors.textSecondary, marginTop: 3 },
  card: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, padding: 16, gap: 14 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  label: { ...Typography.body, color: Colors.textSecondary }, value: { ...Typography.bodyMedium, color: Colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});
