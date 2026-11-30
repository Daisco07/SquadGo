import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Checkbox, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { registrationStore } from '@/shared/store';
import { Button, Icon } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';

/** Выбор роли при первичной регистрации и согласие на обработку данных (FR-02, NFR-11). Шаг 02/03. */
export default function RoleScreen() {
  const { t } = useI18n();
  const draft = registrationStore.useValue();
  const [role, setRole] = useState<'PLAYER' | 'LANDLORD'>(draft.role ?? 'PLAYER');
  const [consent, setConsent] = useState(Boolean(draft.consent));
  const [tried, setTried] = useState(false);

  const next = () => {
    setTried(true);
    if (!consent) return;
    registrationStore.set({ role, consent });
    router.push('/about' as Href);
  };

  return (
    <Page
      title={t.auth.roleTitle}
      subtitle={t.auth.roleSubtitle}
      fallback={'/login' as Href}
      right={<Text style={styles.step}>{t.auth.step(2)}</Text>}
      footer={<Button title={t.common.continue} icon="arrow-right" onPress={next} />}
    >
      {([
        ['PLAYER', t.auth.rolePlayer, t.auth.rolePlayerText],
        ['LANDLORD', t.auth.roleLandlord, t.auth.roleLandlordText],
      ] as const).map(([value, title, text]) => {
        const selected = role === value;
        return (
          <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setRole(value)} style={[styles.card, selected && styles.selected]}>
            <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <Icon name="check" size={15} tintColor={Colors.primaryContent} /> : null}</View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.text}>{text}</Text>
          </Pressable>
        );
      })}
      <Checkbox checked={consent} onChange={setConsent} label={t.auth.consent} error={tried ? t.auth.consentRequired : undefined} />
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { ...Typography.label, color: Colors.textSecondary, marginTop: 8 },
  card: { padding: 18, gap: Spacing.md, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  selected: { borderWidth: 2, borderColor: Colors.primary },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  title: { ...Typography.h2, color: Colors.text },
  text: { ...Typography.body, color: Colors.textSecondary },
});
