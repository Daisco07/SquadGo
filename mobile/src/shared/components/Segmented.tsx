import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';

type Props<T extends string> = {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
};

/** Переключатель из нескольких вариантов в одной строке («Пришёл / Не пришёл», «Русский / Қазақша / English»). */
export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View style={styles.row}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [styles.item, active ? styles.active : styles.inactive, pressed && styles.pressed]}
          >
            <Text numberOfLines={1} style={[styles.text, active ? styles.activeText : styles.inactiveText]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm },
  item: { flex: 1, minHeight: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.sm },
  active: { backgroundColor: Colors.primary },
  inactive: { backgroundColor: Colors.primarySoft },
  text: { ...Typography.bodyMedium, fontWeight: '600' },
  activeText: { color: Colors.primaryContent },
  inactiveText: { color: Colors.primaryText },
  pressed: { opacity: 0.75 },
});
