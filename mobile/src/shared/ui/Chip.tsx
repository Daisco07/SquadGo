import { Pressable, StyleSheet, Text, type PressableProps } from 'react-native';
import { Colors, Radius, Typography } from '@/theme';

type Props = PressableProps & { label: string; selected?: boolean; compact?: boolean };

export function Chip({ label, selected = false, compact = false, style, ...props }: Props) {
  return (
    <Pressable
      {...props}
      style={(state) => [
        styles.base,
        compact && styles.compact,
        selected ? styles.selected : styles.default,
        state.pressed && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      <Text numberOfLines={1} style={[styles.text, selected ? styles.selectedText : styles.defaultText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: Radius.round, borderWidth: 1 },
  compact: { paddingHorizontal: 10, paddingVertical: 6 },
  selected: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  default: { backgroundColor: Colors.surface, borderColor: Colors.borderStrong },
  text: { ...Typography.label },
  selectedText: { color: Colors.primaryText },
  defaultText: { color: Colors.textSecondary },
  pressed: { opacity: 0.72 },
});
