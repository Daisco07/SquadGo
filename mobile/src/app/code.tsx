import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, CodeInput, ErrorText, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { homeFor, useSession } from '@/shared/session';
import { registrationStore } from '@/shared/store';
import { Button } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

/** Shared 6-digit OTP verification: existing user -> session, new user -> onboarding. */
export default function CodeScreen() {
  const { t, errorText } = useI18n();
  const { signIn } = useSession();
  const params = useLocalSearchParams<{ phone?: string; email?: string; method?: string; flow?: string; resend?: string; dev?: string }>();
  const isEmail = params.method === 'email';
  const isRegistrationFlow = params.flow === 'register';
  const target = isEmail ? (params.email ?? '') : (params.phone ?? '');
  const requestInFlight = useRef(false);
  const [code, setCode] = useState('');
  const [dev, setDev] = useState(params.dev ?? '');
  const [left, setLeft] = useState(Number(params.resend ?? 60));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailAction, setEmailAction] = useState<'register' | 'login' | null>(null);

  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  const verify = async (value: string) => {
    if (requestInFlight.current || !target) return;
    requestInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (isEmail) {
        const res = await Api.emailCodeVerify(target, value);
        if (res.registrationRequired) {
          registrationStore.set({
            method: 'email',
            email: target,
            registrationToken: res.registrationToken,
          });

          if (!isRegistrationFlow) {
            setEmailAction('register');
            setError(t.auth.emailNotRegistered);
            setCode('');
            return;
          }

          router.replace('/role' as Href);
        } else {
          if (isRegistrationFlow) {
            await Api.logout(res.refreshToken).catch(() => undefined);
            setEmailAction('login');
            setError(t.auth.emailAlreadyRegistered);
            setCode('');
            return;
          }

          await signIn(res);
          router.replace(homeFor(res.user) as Href);
        }
      } else {
        const res = await Api.smsVerify(target, value);
        if (res.status === 'signed_in') {
          await signIn(res);
          router.replace(homeFor(res.user) as Href);
        } else {
          registrationStore.set({ method: 'sms', phone: target, registrationToken: res.registrationToken });
          router.replace('/role' as Href);
        }
      }
    } catch (e) {
      setError(errorText(e));
      setCode('');
    } finally {
      setBusy(false);
      requestInFlight.current = false;
    }
  };

  const resend = async () => {
    if (requestInFlight.current || !target) return;
    requestInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (isEmail) {
        const res = await Api.emailCodeRequest(target);
        setLeft(res.resendAfterSeconds);
      } else {
        const res = await Api.smsRequest(target);
        setLeft(res.resendInSec);
        setDev(res.devCode ?? '');
      }
      setCode('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      requestInFlight.current = false;
    }
  };

  return (
    <Page title={isEmail ? t.auth.emailCodeTitle : t.auth.codeTitle} subtitle={isEmail ? t.auth.emailCodeSubtitle(target) : t.auth.codeSubtitle(target)} fallback={'/login' as Href}>
      <CodeInput value={code} error={Boolean(error)} onChange={(v) => { setCode(v); if (v.length === 6 && !busy) void verify(v); }} />
      {!isEmail && dev ? <Banner tone="warning" text={t.auth.devCode(dev)} /> : null}
      <ErrorText text={error} />
      {emailAction ? (
        <Pressable
          onPress={() => {
            if (emailAction === 'register') {
              router.replace('/role' as Href);
            } else {
              registrationStore.reset();
              router.replace('/login' as Href);
            }
          }}
        >
          <Text style={styles.link}>
            {emailAction === 'register'
              ? t.auth.emailGoToRegistration
              : t.auth.emailGoToLogin}
          </Text>
        </Pressable>
      ) : null}
      <Button title={t.common.continue} disabled={code.length !== 6 || busy} onPress={() => void verify(code)} />
      {left > 0 ? (
        <Text style={styles.muted}>{t.auth.codeResendIn(left)}</Text>
      ) : (
        <Pressable disabled={busy} onPress={() => void resend()}><Text style={styles.link}>{t.auth.codeResend}</Text></Pressable>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  muted: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
  link: { ...Typography.bodyMedium, color: Colors.primaryText, textAlign: 'center' },
});
