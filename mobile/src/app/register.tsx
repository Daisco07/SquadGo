import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { router, type Href } from 'expo-router';
import { Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { registrationStore } from '@/shared/store';
import { Button, Input } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

/** Регистрация по email, шаг 01/03 (Figma, кадр 2): имя, email, пароль. */
export default function RegisterScreen() {
  const { t } = useI18n();
  const draft = registrationStore.useValue();
  const [name, setName] = useState(draft.name ?? '');
  const [email, setEmail] = useState(draft.email ?? '');
  const [password, setPassword] = useState(draft.password ?? '');
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const ok = name.trim().length >= 2 && emailOk && password.length >= 8;

  return (
    <Page
      title={t.auth.registerTitle}
      subtitle={t.auth.registerSubtitle}
      fallback={'/login' as Href}
      right={<Text style={styles.step}>{t.auth.step(1)}</Text>}
      footer={
        <>
          <Button title={t.common.continue} icon="arrow-right" disabled={!ok} onPress={() => { registrationStore.set({ method: 'email', name: name.trim(), email: email.trim(), password }); router.push('/role' as Href); }} />
          <Pressable onPress={() => router.replace('/login' as Href)}><Text style={styles.hint}>{t.auth.hasAccount} <Text style={styles.link}>{t.auth.signIn}</Text></Text></Pressable>
        </>
      }
    >
      <Input label={t.auth.name} value={name} onChangeText={setName} placeholder={t.auth.namePlaceholder} autoComplete="name" />
      <Input label={t.auth.email} value={email} onChangeText={setEmail} placeholder={t.auth.emailPlaceholder} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={email && !emailOk ? t.auth.emailInvalid : undefined} />
      <Input label={t.auth.password} value={password} onChangeText={setPassword} placeholder={t.auth.passwordNew} secureTextEntry autoComplete="new-password" />
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { ...Typography.label, color: Colors.textSecondary, marginTop: 8 },
  hint: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
  link: { color: Colors.primaryText },
});
