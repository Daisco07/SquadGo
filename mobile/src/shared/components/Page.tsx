import type { PropsWithChildren, ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useI18n } from '@/shared/i18n';
import { Colors, Spacing, Typography } from '@/theme';
import { Screen } from './Screen';

type Props = PropsWithChildren<{
  title: string;
  subtitle?: string;
  /** Скрыть ссылку «‹ Назад» (вкладки и экран блокировки). */
  hideBack?: boolean;
  /** Куда уходить, если в истории некуда вернуться (экран открыт по прямой ссылке). */
  fallback?: Href;
  /** Блок под контентом: обычно основная кнопка экрана. */
  footer?: ReactNode;
  /** Справа от заголовка. */
  right?: ReactNode;
  loading?: boolean;
  onRefresh?: () => void;
}>;

export function goBack(fallback: Href = '/' as Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** Каркас экрана по макету Figma: «‹ Назад», заголовок, подзаголовок и прокручиваемый контент. */
export function Page({ title, subtitle, hideBack, fallback, footer, right, loading, onRefresh, children }: Props) {
  const { t } = useI18n();
  return (
    <Screen scroll contentStyle={styles.content} refreshControl={onRefresh ? <RefreshControl refreshing={false} onRefresh={onRefresh} /> : undefined}>
      {hideBack ? null : (
        <Pressable accessibilityRole="link" hitSlop={10} onPress={() => goBack(fallback)} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <Text style={styles.backText}>{t.common.back}</Text>
        </Pressable>
      )}
      <View style={styles.headRow}>
        <View style={styles.heading}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {loading ? <ActivityIndicator color={Colors.primary} style={styles.loader} /> : children}
      {footer && !loading ? <View style={styles.footer}>{footer}</View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.sm, paddingBottom: Spacing.huge, gap: Spacing.lg },
  back: { alignSelf: 'flex-start', paddingVertical: Spacing.xs },
  backText: { ...Typography.bodyMedium, color: Colors.primaryText },
  pressed: { opacity: 0.6 },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md, marginBottom: Spacing.xs },
  heading: { flex: 1, gap: Spacing.sm },
  title: { ...Typography.h1, color: Colors.text },
  subtitle: { ...Typography.body, color: Colors.textSecondary },
  footer: { gap: Spacing.md, marginTop: Spacing.xs },
  loader: { marginTop: Spacing.huge },
});
