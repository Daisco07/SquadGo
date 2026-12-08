import { avatarImageUri } from '@/shared/api/avatar';
import { useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PublicUser } from '@/shared/api/types';
import { Colors, Radius, Spacing, Typography } from '@/theme';

/** Флажок (согласие на обработку данных, фильтр «только со свободными местами»). */
export function Checkbox({ checked, label, onChange, error }: { checked: boolean; label: string; onChange: (v: boolean) => void; error?: string }) {
  return (
    <View style={styles.cbWrap}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} style={styles.cbRow} hitSlop={6}>
        <View style={[styles.box, checked && styles.boxOn, error && !checked && styles.boxError]}>{checked ? <Text style={styles.tick}>✓</Text> : null}</View>
        <Text style={styles.cbLabel}>{label}</Text>
      </Pressable>
      {error && !checked ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** Ввод SMS-кода из 6 ячеек (дизайн-система Figma: «SMS-код · 4 ячейки»). */
export function CodeInput({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: boolean }) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(true);
  return (
    <Pressable onPress={() => ref.current?.focus()} style={styles.codeRow} accessibilityLabel="SMS">
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const active = focused && i === Math.min(value.length, 5);
        return (
          <View key={i} style={[styles.cell, active && styles.cellActive, error && styles.cellError]}>
            <Text style={styles.cellText}>{value[i] ?? (active ? '|' : '—')}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus
        maxLength={6}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hidden}
      />
    </Pressable>
  );
}

/** Аватар пользователя: фотография либо инициалы. */
export function Avatar({
  user,
  size = 44,
}: {
  user: Pick<PublicUser, 'name' | 'photoUrl'>;
  size?: number;
}) {
  const initials = user.name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const uri = avatarImageUri(user.photoUrl);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const showImage = Boolean(uri && uri !== failedUri);

  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: 'hidden',
        },
      ]}
    >
      {showImage && uri ? (
        <Image
          source={{ uri }}
          resizeMode="cover"
          accessibilityLabel={user.name}
          onError={() => setFailedUri(uri)}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <Text style={[styles.avatarText, { fontSize: size * 0.36 }]}>
          {initials}
        </Text>
      )}
    </View>
  );
}

/** Строка «звёзды» для оценки 1–5 (FR-11). */
export function Stars({ value, onChange, size = 30 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={!onChange} hitSlop={6} accessibilityLabel={`${n} / 5`} onPress={() => onChange?.(n)}>
          <Text style={{ fontSize: size, lineHeight: size + 4, color: Colors.primary }}>{n <= value ? '★' : '☆'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ErrorText({ text }: { text?: string | null }) {
  return text ? <Text style={styles.errorBlock}>{text}</Text> : null;
}

const styles = StyleSheet.create({
  cbWrap: { gap: Spacing.xs },
  cbRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface, marginTop: 1 },
  boxOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  boxError: { borderColor: Colors.danger },
  tick: { color: Colors.primaryContent, fontSize: 14, fontWeight: '700' },
  cbLabel: { ...Typography.body, color: Colors.text, flex: 1 },
  error: { ...Typography.label, color: Colors.danger, marginLeft: 34 },
  codeRow: { flexDirection: 'row', gap: Spacing.xs },
  cell: { flex: 1, height: 60, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  cellActive: { borderColor: Colors.primary, borderWidth: 2 },
  cellError: { borderColor: Colors.danger },
  cellText: { fontSize: 24, fontWeight: '700', color: Colors.text },
  hidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  avatar: { backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  avatarText: { color: Colors.primaryText, fontWeight: '700' },
  stars: { flexDirection: 'row', gap: Spacing.md },
  errorBlock: { ...Typography.body, color: Colors.danger },
});
