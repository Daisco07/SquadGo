import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Game } from '@/shared/types/game';
import { Button, Chip, Icon, IconButton } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { gameAction } from './gameAction';
import { GameProgress } from './GameProgress';

type Props = {
  game: Game;
  onPress?: () => void;
  onJoin?: () => void;
  onCancel?: () => void;
  onFavorite?: () => void;
};

export function GameCard({ game, onPress, onJoin, onCancel, onFavorite }: Props) {
  const tone = game.statusTone;
  const action = gameAction(game);
  const handler = action.kind === 'join' ? onJoin : action.kind === 'cancel' ? onCancel : undefined;
  const statusStyle = tone === 'warning'
    ? { bg: Colors.warningSoft, text: Colors.warningText, dot: Colors.warning }
    : tone === 'success'
      ? { bg: Colors.successSoft, text: Colors.success, dot: Colors.success }
      : { bg: Colors.primarySoft, text: Colors.primaryText, dot: '#3B82F6' };

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.topActions}>
        <View style={styles.sportTag}><Text style={styles.sportText}>{game.sport}</Text></View>
        {onFavorite ? (
          <IconButton
            icon="heart"
            size={30}
            iconSize={17}
            active={game.favorite}
            accessibilityLabel={game.favorite ? 'Убрать из избранного' : 'Добавить в избранное'}
            onPress={(event) => {
              event.stopPropagation();
              onFavorite();
            }}
          />
        ) : null}
      </View>
      <View style={styles.info}>
        <Text style={styles.title}>{game.title}</Text>
        <View style={styles.metaRow}><Icon name="calendar-days" size={16} tintColor={Colors.primaryText} /><Text style={styles.metaStrong}>{game.date} · {game.time}</Text></View>
        <View style={styles.metaRowTop}><Icon name="map-pin" size={16} /><View style={styles.venueBlock}><Text style={styles.venue}>{game.venue}</Text><Text style={styles.address}>{game.district} · {game.city}</Text></View></View>
        <View style={styles.levelRow}>
          <Chip label={game.level} compact />
          <View style={[styles.status, { backgroundColor: statusStyle.bg }]}><View style={[styles.statusDot, { backgroundColor: statusStyle.dot }]} /><Text style={[styles.statusText, { color: statusStyle.text }]}>{game.statusLabel}</Text></View>
        </View>
        <GameProgress taken={game.seatsTaken} total={game.seatsTotal} tone={game.statusTone} />
        <View style={styles.priceRow}>
          <View><Text style={styles.price}>{game.pricePerSeat.toLocaleString('ru-RU')} ₸</Text><Text style={styles.priceCaption}>за игрока</Text></View>
          <Button
            title={action.title}
            variant={action.kind === 'cancel' ? 'danger' : 'primary'}
            disabled={!handler}
            onPress={(event) => { event.stopPropagation(); handler?.(); }}
            style={styles.joinButton}
          />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.lg, overflow: 'hidden' },
  pressed: { opacity: 0.86 }, topActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12 },
  sportTag: { paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.round, backgroundColor: Colors.surface }, sportText: { ...Typography.label, color: Colors.text },
  info: { padding: 16, gap: 12 }, title: { ...Typography.h2, color: Colors.text }, metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 }, metaRowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  metaStrong: { ...Typography.label, color: Colors.text, fontWeight: '500' }, venueBlock: { flex: 1, gap: 3 }, venue: { ...Typography.body, color: Colors.text, lineHeight: 17 }, address: { ...Typography.label, color: Colors.textSecondary, lineHeight: 17 },
  levelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm }, status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: Radius.sm },
  statusDot: { width: 6, height: 6, borderRadius: 3 }, statusText: { ...Typography.label }, priceRow: { flexDirection: 'row', alignItems: 'center', gap: 16 }, price: { ...Typography.h2, color: Colors.text },
  priceCaption: { ...Typography.label, color: Colors.textSecondary, marginTop: 3 }, joinButton: { flex: 1, minHeight: 44 },
});
