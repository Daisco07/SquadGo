import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Game } from '@/shared/api/types';
import { districtLabel, formatDay, formatPrice, formatRange } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { Button, Icon } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { GameProgress } from './GameProgress';
import { gameTitle, hasActiveBooking, statusTone, useGameStatus } from './gameText';

type Props = { game: Game; onPress?: () => void; onTake?: () => void };

/** Карточка матча (Figma, дизайн-система «Карточка матча»). Название — вид спорта и площадка. */
export function GameCard({ game, onPress, onTake }: Props) {
  const { t, lang, name } = useI18n();
  const status = useGameStatus(game);
  const tone = statusTone(game);
  const palette = tone === 'warning'
    ? { bg: Colors.warningSoft, text: Colors.warningText, dot: Colors.warning }
    : tone === 'danger' ? { bg: Colors.dangerSoft, text: Colors.danger, dot: Colors.danger }
    : tone === 'success' ? { bg: Colors.successSoft, text: Colors.success, dot: Colors.success }
    : { bg: Colors.primarySoft, text: Colors.primaryText, dot: '#3B82F6' };

  const booked = hasActiveBooking(game);
  const canTake = game.status === 'OPEN' && game.seatsFree > 0 && !booked && !game.isOrganizer && !game.isExcluded;
  const buttonTitle = game.isOrganizer ? t.game.youOrganize : booked ? t.game.booked : game.seatsFree === 0 ? t.game.full : t.game.takeSeat;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.sportTag}><Text style={styles.sportText} numberOfLines={1}>{name(game.sport)}</Text></View>
      <Text style={styles.title} numberOfLines={2}>{gameTitle(game, name)}</Text>
      <View style={styles.metaRow}>
        <Icon name="calendar-days" size={16} tintColor={Colors.primaryText} />
        <Text style={styles.metaStrong} numberOfLines={1}>{formatDay(game.startTime, lang)} · {formatRange(game.startTime, game.endTime)}</Text>
      </View>
      <View style={styles.metaRowTop}>
        <Icon name="map-pin" size={16} />
        <View style={styles.flex}>
          <Text style={styles.venue} numberOfLines={1}>{game.venue.name}</Text>
          <Text style={styles.address} numberOfLines={1}>{districtLabel(game.venue.district, name)}</Text>
        </View>
      </View>
      <View style={styles.statusRow}>
        <Text style={styles.min} numberOfLines={1}>{t.game.minPlayers(game.minPlayers)}</Text>
        <View style={[styles.status, { backgroundColor: palette.bg }]}>
          <View style={[styles.dot, { backgroundColor: palette.dot }]} />
          <Text style={[styles.statusText, { color: palette.text }]} numberOfLines={1}>{status}</Text>
        </View>
      </View>
      <GameProgress taken={game.seatsTaken} total={game.seatsTotal} tone={tone} />
      <View style={styles.priceRow}>
        <View>
          <Text style={styles.price} numberOfLines={1}>{formatPrice(game.pricePerSeat)}</Text>
          <Text style={styles.priceCaption}>{t.game.perPlayer}</Text>
        </View>
        {onTake ? (
          <Button title={buttonTitle} disabled={!canTake} variant={canTake ? 'primary' : 'muted'} style={styles.take} onPress={(e) => { e.stopPropagation(); onTake(); }} />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.lg, padding: Spacing.lg, gap: 12 },
  pressed: { opacity: 0.86 },
  sportTag: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.round },
  sportText: { ...Typography.label, color: Colors.text },
  title: { ...Typography.h2, color: Colors.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaRowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  metaStrong: { ...Typography.label, color: Colors.text, fontWeight: '500', flexShrink: 1 },
  flex: { flex: 1, gap: 3 },
  venue: { ...Typography.body, color: Colors.text, lineHeight: 17 },
  address: { ...Typography.label, color: Colors.textSecondary },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  min: { ...Typography.label, color: Colors.textSecondary, flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: Radius.sm, flexShrink: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { ...Typography.label, flexShrink: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  price: { ...Typography.h2, color: Colors.text },
  priceCaption: { ...Typography.label, color: Colors.textSecondary, marginTop: 3 },
  take: { flex: 1, minHeight: 44 },
});
