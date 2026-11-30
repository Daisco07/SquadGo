import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import type { Lang } from '@/shared/api/types';
import { ErrorText, Page, SectionLabel, Segmented } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { homeFor, useSession } from '@/shared/session';
import { registrationStore } from '@/shared/store';
import { Button, Input } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

/** «Давай знакомиться» (шаг 03/03): имя и язык интерфейса ru/kk (NFR-06), затем создание пользователя. */
export default function AboutScreen() {
  const { t, lang, setLang, errorText } = useI18n();
  const { signIn } = useSession();
  const draft = registrationStore.useValue();
  const [name, setName] = useState(draft.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    if (!draft.role || !draft.consent) return router.replace('/role' as Href);
    setBusy(true);
    setError(null);
    try {
      const profile = { name: name.trim(), role: draft.role, language: lang, consent: true as const };
      const session =
        draft.method === 'sms' && draft.registrationToken
          ? await Api.smsRegister(draft.registrationToken, profile)
          : await Api.emailRegister(draft.email ?? '', draft.password ?? '', profile);
      registrationStore.reset();
      await signIn(session);
      router.replace(homeFor(session.user) as Href);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title={t.auth.profileTitle}
      subtitle={t.auth.profileSubtitle}
      fallback={'/login' as Href}
      right={<Text style={styles.step}>{t.auth.step(3)}</Text>}
      footer={<Button title={busy ? t.common.loading : t.auth.finish} disabled={busy || name.trim().length < 2} onPress={() => void finish()} />}
    >
      <Input label={t.auth.name} value={name} onChangeText={setName} placeholder={t.auth.namePlaceholder} autoComplete="name" />
      <SectionLabel>{t.auth.language}</SectionLabel>
      <Segmented<Lang> options={[{ value: 'ru', label: 'Русский' }, { value: 'kk', label: 'Қазақша' }]} value={lang} onChange={setLang} />
      <ErrorText text={error} />
    </Page>
  );
}

const styles = StyleSheet.create({ step: { ...Typography.label, color: Colors.textSecondary, marginTop: 8 } });
