import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, CodeInput, ErrorText, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { homeFor, useSession } from '@/shared/session';
import { registrationStore } from '@/shared/store';
import { Button } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

/** Ввод SMS-кода (UC-01) и повторная отправка (S-01). */
export default function CodeScreen() {
  const { t, errorText } = useI18n();
  const { signIn } = useSession();
  const params = useLocalSearchParams<{ phone: string; resend?: string; dev?: string }>();
  const [code, setCode] = useState('');
  const [dev, setDev] = useState(params.dev ?? '');
  const [left, setLeft] = useState(Number(params.resend ?? 60));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  const verify = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await Api.smsVerify(params.phone, value);
      if (res.status === 'signed_in') {
        await signIn(res);
        router.replace(homeFor(res.user) as Href);
      } else {
        registrationStore.set({ method: 'sms', registrationToken: res.registrationToken });
        router.replace('/role' as Href);
      }
    } catch (e) {
      setError(errorText(e));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    try {
      const res = await Api.smsRequest(params.phone);
      setLeft(res.resendInSec);
      setDev(res.devCode ?? '');
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Page title={t.auth.codeTitle} subtitle={t.auth.codeSubtitle(params.phone)} fallback={'/login' as Href}>
      <CodeInput value={code} error={Boolean(error)} onChange={(v) => { setCode(v); if (v.length === 6 && !busy) void verify(v); }} />
      {dev ? <Banner tone="warning" text={t.auth.devCode(dev)} /> : null}
      <ErrorText text={error} />
      <Button title={t.common.continue} disabled={code.length !== 6 || busy} onPress={() => void verify(code)} />
      {left > 0 ? (
        <Text style={styles.muted}>{t.auth.codeResendIn(left)}</Text>
      ) : (
        <Pressable onPress={() => void resend()}><Text style={styles.link}>{t.auth.codeResend}</Text></Pressable>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  muted: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
  link: { ...Typography.bodyMedium, color: Colors.primaryText, textAlign: 'center' },
});
