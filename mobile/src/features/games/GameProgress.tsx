import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/shared/i18n';
import { Colors, Typography } from '@/theme';
import type { Tone } from './gameText';

// При большом составе сегменты становятся тоньше волоса — переходим на сплошную полосу.
const MAX_SEGMENTS = 16;

/** Полоска мест: число сегментов совпадает с числом мест (исправление недели 10: «12 / 12»). */
export function GameProgress({ taken, total, tone = 'info' }: { taken: number; total: number; tone?: Tone }) {
  const { t } = useI18n();
  const color = tone === 'warning' ? Colors.warning : tone === 'success' ? Colors.success : tone === 'danger' ? Colors.danger : Colors.primary;
  const ratio = total > 0 ? Math.min(1, taken / total) : 0;
  return (
    <View style={styles.wrapper}>
      {total <= MAX_SEGMENTS ? (
        <View style={styles.track}>
          {Array.from({ length: total }, (_, i) => <View key={i} style={[styles.part, { backgroundColor: i < taken ? color : Colors.border }]} />)}
        </View>
      ) : (
        <View style={styles.bar}><View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: color }]} /></View>
      )}
      <Text style={styles.caption} numberOfLines={1}>{t.game.team(taken, total)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  track: { flexDirection: 'row', gap: 3 },
  part: { flex: 1, height: 4, borderRadius: 2 },
  bar: { height: 4, borderRadius: 2, backgroundColor: Colors.border, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  caption: { ...Typography.label, color: Colors.textSecondary },
});
