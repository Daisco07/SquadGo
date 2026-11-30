import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';

export type Tone = 'default' | 'info' | 'danger' | 'warning' | 'success';

const toneColors: Record<Tone, { bg: string; border: string; text: string }> = {
  default: { bg: Colors.surface, border: Colors.border, text: Colors.textSecondary },
  info: { bg: Colors.primarySoft, border: Colors.primarySoft, text: Colors.primaryText },
  danger: { bg: Colors.dangerSoft, border: Colors.dangerSoft, text: Colors.danger },
  warning: { bg: Colors.warningSoft, border: Colors.warningSoft, text: Colors.warningText },
  success: { bg: Colors.successSoft, border: Colors.successSoft, text: Colors.success },
};

export const toneText = (tone: Tone) => toneColors[tone].text;

type CardProps = PropsWithChildren<{ tone?: Tone; style?: StyleProp<ViewStyle> }>;

/** Карточка-контейнер макета: белая с рамкой или тонированная (инфо, ошибка, предупреждение). */
export function Card({ tone = 'default', style, children }: CardProps) {
  const c = toneColors[tone];
  return <View style={[styles.card, { backgroundColor: c.bg, borderColor: c.border }, style]}>{children}</View>;
}

/** Короткое сообщение в цветной плашке: «Сейчас деньги не спишутся…», «Недостаточно средств…». */
export function Banner({ tone = 'info', text }: { tone?: Tone; text: string }) {
  const c = toneColors[tone];
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }]}>
      <Text style={[styles.bannerText, { color: c.text }]}>{text}</Text>
    </View>
  );
}

/** Маленькая цветная подпись над заголовком карточки: «Сбор открыт · 7 / 10». */
export function StatusLabel({ text, tone = 'info' }: { text: string; tone?: Tone }) {
  return <Text style={[styles.status, { color: toneColors[tone].text }]} numberOfLines={2}>{text}</Text>;
}

export function CardTitle({ children }: PropsWithChildren) {
  return <Text style={styles.title}>{children}</Text>;
}

export function CardText({ children, strong }: PropsWithChildren<{ strong?: boolean }>) {
  return <Text style={[styles.text, strong && styles.strong]}>{children}</Text>;
}

/** Строка «название — значение» (расчёт выплаты, детали брони). */
export function KeyValue({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={[styles.kvValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

/** Подпись над полем или блоком («Способ оплаты», «Причина»). */
export function SectionLabel({ children }: PropsWithChildren) {
  return <Text style={styles.section}>{children}</Text>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  banner: { borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 12 },
  bannerText: { ...Typography.body },
  status: { ...Typography.label, fontWeight: '600' },
  title: { ...Typography.h2, color: Colors.text },
  text: { ...Typography.body, color: Colors.textSecondary },
  strong: { color: Colors.text, fontWeight: '600' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.lg },
  kvLabel: { ...Typography.body, color: Colors.textSecondary, flexShrink: 1 },
  kvValue: { ...Typography.body, color: Colors.text, textAlign: 'right' },
  section: { ...Typography.label, color: Colors.textSecondary, marginBottom: -Spacing.sm },
});
