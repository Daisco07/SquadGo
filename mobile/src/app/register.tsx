import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { ErrorText, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { registrationStore } from '@/shared/store';
import { Button, Input } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

/** Registration entry: email OTP, then role and the full profile form. */
export default function RegisterScreen() {
  const { t, errorText } = useI18n();
  const draft = registrationStore.useValue();
  const [email, setEmail] = useState(draft.email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  const submit = async () => {
    if (!emailOk || busy) return;
    setBusy(true);
    setError(null);
    try {
      const normalized = email.trim().toLowerCase();
      const res = await Api.emailCodeRequest(normalized);
      registrationStore.reset();
      registrationStore.set({ method: 'email', email: normalized });
      router.push({ pathname: '/code', params: { method: 'email', flow: 'register', email: normalized, resend: String(res.resendAfterSeconds) } } as Href);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={t.auth.registerTitle} subtitle="Подтверди Email, затем выбери роль и заполни профиль." fallback={'/login' as Href}
      footer={<>
        <ErrorText text={error} />
        <Button title={busy ? t.common.loading : t.auth.getCode} icon="arrow-right" disabled={busy || !emailOk} onPress={() => void submit()} />
        <Pressable onPress={() => router.replace('/login' as Href)}>
          <Text style={styles.hint}>{t.auth.hasAccount} <Text style={styles.link}>{t.auth.signIn}</Text></Text>
        </Pressable>
      </>}
    >
      <Input label={t.auth.email} value={email} onChangeText={setEmail} placeholder={t.auth.emailPlaceholder} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={email && !emailOk ? t.auth.emailInvalid : undefined} />
    </Page>
  );
}

const styles = StyleSheet.create({
  hint: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
  link: { color: Colors.primaryText },
});
