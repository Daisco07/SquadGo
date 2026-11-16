import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { Icon, type IconName } from './Icon';

type Props = PressableProps & {
  title: string;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
};

export function Button({ title, variant = 'primary', icon, disabled, style, ...props }: Props) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      {...props}
      disabled={disabled}
      style={(state) => [
        styles.base,
        styles[variant],
        disabled && styles.disabled,
        state.pressed && !disabled && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      <View style={styles.content}>
        {icon ? <Icon name={icon} size={18} tintColor={isPrimary ? Colors.primaryContent : undefined} /> : null}
        <Text
          numberOfLines={1}
          style={[
            styles.text,
            isPrimary ? styles.primaryText : styles.secondaryText,
            variant === 'danger' && styles.dangerText,
          ]}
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
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, maxWidth: '100%' },
  text: { ...Typography.button, flexShrink: 1, textAlign: 'center' },
  primaryText: { color: Colors.primaryContent },
  secondaryText: { color: Colors.text },
  dangerText: { color: Colors.danger },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.78 },
});
