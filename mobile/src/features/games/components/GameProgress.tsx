import { StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '@/theme';
import { pluralize } from '../api/games.api';

type Props = { taken: number; total: number; tone?: 'available' | 'warning' | 'success' };

// При большом составе сегменты становятся тоньше волоса — переходим на сплошную полосу.
const MAX_SEGMENTS = 16;

export function GameProgress({ taken, total, tone = 'available' }: Props) {
  const activeColor = tone === 'warning' ? Colors.warning : tone === 'success' ? Colors.success : Colors.primary;
  const ratio = total > 0 ? Math.min(1, taken / total) : 0;

  return (
    <View style={styles.wrapper}>
      {total <= MAX_SEGMENTS ? (
        <View style={styles.track}>
          {Array.from({ length: total }, (_, index) => (
            <View key={index} style={[styles.part, { backgroundColor: index < taken ? activeColor : Colors.border }]} />
          ))}
        </View>
      ) : (
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${ratio * 100}%`, backgroundColor: activeColor }]} />
        </View>
      )}
      <Text style={styles.caption} numberOfLines={1}>
        В команде {taken} из {total} {pluralize(total, 'игрока', 'игроков', 'игроков')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  track: { flexDirection: 'row', gap: 3 },
  part: { flex: 1, height: 4, borderRadius: 2 },
  bar: { height: 4, borderRadius: 2, backgroundColor: Colors.border, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  caption: { ...Typography.label, color: Colors.textSecondary },
});
