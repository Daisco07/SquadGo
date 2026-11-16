import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';

type Props = TextInputProps & { label: string; error?: string };

export function Input({ label, error, style, multiline, ...props }: Props) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        multiline={multiline}
        placeholderTextColor={Colors.textMuted}
        style={[styles.input, multiline && styles.multiline, error && styles.inputError, style]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.sm },
  label: { ...Typography.label, color: Colors.textSecondary },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 21,
  },
  multiline: { minHeight: 104, textAlignVertical: 'top' },
  inputError: { borderColor: Colors.danger },
  error: { ...Typography.label, color: Colors.danger },
});
