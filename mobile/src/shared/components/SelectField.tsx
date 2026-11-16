import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { Icon } from '@/shared/ui';

type Props = { label: string; value: string; onPress?: () => void };

export function SelectField({ label, value, onPress }: Props) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={onPress} style={({ pressed }) => [styles.control, pressed && styles.pressed]}>
        <Text style={styles.value}>{value}</Text>
        <Icon name="chevron-down" size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.sm },
  label: { ...Typography.label, color: Colors.textSecondary },
  control: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  value: { flex: 1, ...Typography.body, color: Colors.text },
  pressed: { opacity: 0.75 },
});
