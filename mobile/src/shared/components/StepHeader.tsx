import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Colors, Spacing, Typography } from '@/theme';
import { IconButton } from '@/shared/ui';

type Props = { step: string; hideBack?: boolean };

export function StepHeader({ step, hideBack = false }: Props) {
  return (
    <View style={styles.header}>
      {hideBack ? <View style={styles.placeholder} /> : <IconButton icon="arrow-left" onPress={() => router.back()} />}
      <Text style={styles.step}>{step}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xxl,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  placeholder: { width: 36, height: 36 },
  step: { ...Typography.label, color: Colors.textSecondary },
});
