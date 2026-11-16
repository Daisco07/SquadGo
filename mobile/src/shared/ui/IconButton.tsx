import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { Colors, Radius } from '@/theme';
import { Icon, type IconName } from './Icon';

type Props = PressableProps & { icon: IconName; size?: number; iconSize?: number; badge?: boolean; active?: boolean };

export function IconButton({ icon, size = 36, iconSize = 20, badge, active = false, style, ...props }: Props) {
  return (
    <Pressable
      {...props}
      accessibilityState={{ selected: active, ...props.accessibilityState }}
      style={(state) => [styles.base, { width: size, height: size }, active && styles.active, state.pressed && styles.pressed, typeof style === 'function' ? style(state) : style]}
    >
      <Icon name={icon} size={iconSize} tintColor={active ? Colors.primary : undefined} />
      {badge ? <View style={styles.badge} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  badge: { position: 'absolute', right: 6, top: 5, width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  pressed: { opacity: 0.75 },
});
