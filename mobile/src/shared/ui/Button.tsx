import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { Icon, type IconName } from './Icon';

type Props = PressableProps & {
  title: string;
  /**
   * primary — основное действие; secondary — белая с рамкой; danger — белая с красной рамкой;
   * soft — светло-синяя (второстепенное действие в макете); dangerSoft — светло-красная (опасное действие);
   * muted — серая заглушка для недоступного действия («Место уже забронировано»).
   */
  variant?: 'primary' | 'secondary' | 'danger' | 'soft' | 'dangerSoft' | 'muted';
  icon?: IconName;
};

export function Button({ title, variant = 'primary', icon, disabled, style, ...props }: Props) {
  const isPrimary = variant === 'primary';
  const textStyle = {
    primary: styles.primaryText,
    secondary: styles.secondaryText,
    danger: styles.dangerText,
    soft: styles.softText,
    dangerSoft: styles.dangerText,
    muted: styles.mutedText,
  }[variant];
  // muted сама по себе выглядит неактивной, поэтому не притушиваем её ещё раз.
  const dim = disabled && variant !== 'muted';
  return (
    <Pressable
      {...props}
      disabled={disabled}
      style={(state) => [
        styles.base,
        styles[variant],
        dim && styles.disabled,
        state.pressed && !disabled && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      <View style={styles.content}>
        {icon ? <Icon name={icon} size={18} tintColor={isPrimary ? Colors.primaryContent : undefined} /> : null}
        <Text
          numberOfLines={1}
          style={[styles.text, textStyle]}
        >
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
  },
  primary: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  secondary: { backgroundColor: Colors.surface, borderColor: Colors.borderStrong },
  danger: { backgroundColor: Colors.surface, borderColor: Colors.danger },
  soft: { backgroundColor: Colors.primarySoft, borderColor: Colors.primarySoft },
  dangerSoft: { backgroundColor: Colors.dangerSoft, borderColor: Colors.dangerSoft },
  muted: { backgroundColor: Colors.border, borderColor: Colors.border },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, maxWidth: '100%' },
  text: { ...Typography.button, flexShrink: 1, textAlign: 'center' },
  primaryText: { color: Colors.primaryContent },
  secondaryText: { color: Colors.text },
  dangerText: { color: Colors.danger },
  softText: { color: Colors.primaryText },
  mutedText: { color: Colors.textSecondary },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.78 },
});
