import { StyleSheet, Text, View } from 'react-native';
import { Colors, Spacing, Typography } from '@/theme';

type Props = { taken: number; total: number; tone?: 'available' | 'warning' | 'success' };

export function GameProgress({ taken, total, tone = 'available' }: Props) {
  const activeColor = tone === 'warning' ? Colors.warning : tone === 'success' ? Colors.success : Colors.primary;
  return (
    <View style={styles.wrapper}>
      <View style={styles.track}>
        {Array.from({ length: total }, (_, index) => (
          <View key={index} style={[styles.part, { backgroundColor: index < taken ? activeColor : Colors.border }]} />
        ))}
      </View>
      <Text style={styles.caption}>{taken} из {total} игроков уже в команде</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  track: { flexDirection: 'row', gap: 3 },
  part: { flex: 1, height: 4, borderRadius: 2 },
  caption: { ...Typography.label, color: Colors.textSecondary },
});
