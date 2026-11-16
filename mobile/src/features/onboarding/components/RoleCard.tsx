import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { Icon } from '@/shared/ui';

type Props = {
  title: string;
  description: string;
  selected: boolean;
  onPress: () => void;
};

export function RoleCard({ title, description, selected, onPress }: Props) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, selected && styles.selected, pressed && styles.pressed]}>
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <Icon name="check" size={15} tintColor={Colors.primaryContent} /> : null}
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    gap: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  selected: { borderWidth: 2, borderColor: Colors.primary },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface },
  radioSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  title: { ...Typography.h2, color: Colors.text },
  description: { ...Typography.body, color: Colors.textSecondary, lineHeight: 20 },
  pressed: { opacity: 0.78 },
});
