import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { ApiError } from '@/shared/api/client';
import { ErrorText, Screen, Segmented } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { registrationStore } from '@/shared/store';
import { Button, Icon, Input, Logo } from '@/shared/ui';
import { Colors, Spacing, Typography } from '@/theme';

type Method = 'sms' | 'email';

/** Вход (Figma, кадр 1). Два способа: номер телефона + SMS-код (FR-01) или email + одноразовый код. */
export default function LoginScreen() {
  const { t, errorText } = useI18n();
    const [method, setMethod] = useState<Method>('sms');
  const [phone, setPhone] = useState('+7 ');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (method === 'sms') {
        const res = await Api.smsRequest(phone);
        registrationStore.reset();
        registrationStore.set({ method: 'sms', phone });
        router.push({ pathname: '/code', params: { phone, resend: String(res.resendInSec), dev: res.devCode ?? '' } } as unknown as Href);
      } else {
        const normalized = email.trim().toLowerCase();
        const res = await Api.emailCodeRequest(normalized, 'login');
        registrationStore.reset();
        registrationStore.set({ method: 'email', email: normalized });
        router.push({ pathname: '/code', params: { method: 'email', flow: 'login', email: normalized, resend: String(res.resendAfterSeconds) } } as Href);
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_REGISTERED') {
        setError(t.auth.emailNotRegistered);
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.top}>
        <Logo />
        <View style={styles.intro}>
          <Text style={styles.eyebrow}>{t.auth.eyebrow}</Text>
          <Text style={styles.title}>{t.auth.title}</Text>
          <Text style={styles.subtitle}>{t.auth.subtitle}</Text>
        </View>
        <Segmented options={[{ value: 'sms', label: t.auth.byPhone }, { value: 'email', label: t.auth.byEmail }]} value={method} onChange={(m) => { setMethod(m); setError(null); }} />
        <View style={styles.form}>
          {method === 'sms' ? (
            <Input label={t.auth.phone} value={phone} onChangeText={setPhone} placeholder={t.auth.phonePlaceholder} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          ) : (
            <>
              <Input label={t.auth.email} value={email} onChangeText={(value) => { setEmail(value); setError(null); }} placeholder={t.auth.emailPlaceholder} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />

            </>
          )}
          <ErrorText text={error} />
          <Button
            title={busy ? t.auth.signingIn : t.auth.getCode}
            icon="arrow-right"
            disabled={busy || (method === 'sms' ? phone.replace(/\D/g, '').length < 11 : !/^\S+@\S+\.\S+$/.test(email.trim()))}
            onPress={() => void submit()}
          />
          {method === 'email' ? (
            <Pressable onPress={() => { registrationStore.reset(); registrationStore.set({ method: 'email' }); router.push('/register' as Href); }}>
              <Text style={styles.create}>{t.auth.noAccount} <Text style={styles.link}>{t.auth.createAccount}</Text></Text>
            </Pressable>
          ) : null}
          <View style={styles.privacy}><Icon name="check" size={14} tintColor={Colors.primaryText} /><Text style={styles.privacyText}>{t.auth.privacy}</Text></View>
        </View>
      </KeyboardAvoidingView>
      <Text style={styles.terms}>{t.auth.terms}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24, gap: 24 },
  top: { gap: 26 },
  intro: { gap: 10 },
  eyebrow: { ...Typography.label, fontWeight: '600', color: Colors.primaryText, letterSpacing: 0.2 },
  title: { ...Typography.h1, color: Colors.text },
  subtitle: { ...Typography.body, color: Colors.textSecondary },
  form: { gap: Spacing.md },
  create: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
  link: { color: Colors.primaryText },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  privacyText: { ...Typography.caption, color: Colors.textSecondary },
  terms: { ...Typography.caption, color: Colors.textSecondary, lineHeight: 19 },
});
