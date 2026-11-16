import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';

type Props = { title: string; description: string };

export function EmptyState({ title, description }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, backgroundColor: Colors.surface, padding: Spacing.xxl, gap: Spacing.sm },
  title: { ...Typography.h2, color: Colors.text },
  description: { ...Typography.body, color: Colors.textSecondary, textAlign: 'center' },
});
