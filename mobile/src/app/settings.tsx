import { AvatarEditor } from '@/features/AvatarEditor';
import { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Alert, Platform } from 'react-native';
import { Api } from '@/shared/api/endpoints';
import type { Lang } from '@/shared/api/types';
import { Banner, Card, CardText, ErrorText, Page, SectionLabel, Segmented, SelectField } from '@/shared/components';
import { formatPhone } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { homeFor, useSession } from '@/shared/session';
import { Button, Input } from '@/shared/ui';

/**
 * «Настройки» (Figma, кадр 26): переключатель языка ru / kk (NFR-06) — все тексты меняются сразу
 * и язык сохраняется в профиле (User.language). Телефон и email видны только владельцу (NFR-07).
 */
export default function SettingsScreen() {
  const { t, lang, setLang, errorText } = useI18n();
  const { user, setUser } = useSession();
  const [name, setName] = useState(user?.name ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changeLang = async (l: Lang) => {
    setLang(l);
    try {
      setUser(await Api.updateMe({ language: l }));
    } catch (e) {
      setError(errorText(e));
    }
  };

  const saveName = async () => {
    setError(null);
    try {
      setUser(await Api.updateMe({ name: name.trim() }));
      setMsg(t.settings.saved);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const switchRole = async () => {
    if (!user || user.role === 'ADMIN') return;
    try {
      const updated = await Api.changeRole(
        user.role === 'PLAYER' ? 'LANDLORD' : 'PLAYER',
      );
      setUser(updated);
      router.replace(homeFor(updated) as Href);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const policy = () => (Platform.OS === 'web' ? window.alert(t.settings.policyText) : Alert.alert(t.settings.policy, t.settings.policyText));

  return (
    <Page title={t.settings.title} subtitle={t.settings.subtitle}>
      {user ? <AvatarEditor user={user} /> : null}
      <SectionLabel>{t.settings.language}</SectionLabel>
      <Segmented<Lang> options={[{ value: 'ru', label: 'Русский' }, { value: 'kk', label: 'Қазақша' }]} value={lang} onChange={(l) => void changeLang(l)} />
      <Input label={t.settings.name} value={name} onChangeText={setName} />
      <Button title={t.common.save} variant="soft" disabled={name.trim().length < 2 || name.trim() === user?.name} onPress={() => void saveName()} />
      {msg ? <Banner tone="success" text={msg} /> : null}
      <SelectField label={t.settings.role} value={t.role[user?.role ?? 'PLAYER']} />
      {user && user.role !== 'ADMIN' ? <Button title={t.settings.switchRole(t.role[user.role === 'PLAYER' ? 'LANDLORD' : 'PLAYER'])} variant="soft" onPress={() => void switchRole()} /> : null}
      {user?.phone ? <SelectField label={t.settings.phone} value={formatPhone(user.phone)} /> : null}
      {user?.email ? <SelectField label={t.settings.email} value={user.email} /> : null}
      <Card><CardText>{t.settings.privacy}</CardText></Card>
      <Button title={t.settings.policy} variant="soft" onPress={policy} />
      <ErrorText text={error} />
    </Page>
  );
}
