import { useState } from 'react';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, ErrorText, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button, Input } from '@/shared/ui';

/** Настройки системы (AppSetting): комиссия, сроки холда, окна и лимиты — ТЗ оставляет их настраиваемыми. */
export default function AdminSettingsScreen() {
  const { t, errorText } = useI18n();
  const { data, error, loading, setData } = useLoad(() => Api.adminSettings());
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const save = async (key: string) => {
    setSaveError(null);
    try {
      setData(await Api.adminUpdateSetting(key, edits[key]));
      setEdits((e) => {
        const { [key]: _, ...rest } = e;
        return rest;
      });
    } catch (e) {
      setSaveError(errorText(e));
    }
  };

  return (
    <Page title={t.admin.settingsTitle} loading={loading && !data}>
      {error ? <Banner tone="danger" text={error} /> : null}
      <ErrorText text={saveError} />
      {data?.map((s) => (
        <Card key={s.key}>
          <CardTitle>{s.key}</CardTitle>
          <CardText>{s.description}</CardText>
          <Input label={s.key} value={edits[s.key] ?? s.value} keyboardType="numeric" onChangeText={(v) => setEdits((e) => ({ ...e, [s.key]: v }))} />
          {edits[s.key] !== undefined && edits[s.key] !== s.value ? <Button title={t.common.save} variant="soft" onPress={() => void save(s.key)} /> : null}
        </Card>
      ))}
    </Page>
  );
}
