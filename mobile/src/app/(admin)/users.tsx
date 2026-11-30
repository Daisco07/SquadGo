import { useState } from 'react';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, ErrorText, Page, StatusLabel } from '@/shared/components';
import { formatPhone } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button, Input } from '@/shared/ui';

/** Пользователи: блокировка и разблокировка (FR-28). Контакты видит только администратор (для поддержки). */
export default function AdminUsersScreen() {
  const { t, errorText } = useI18n();
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useLoad(() => Api.adminUsers(q.trim() || undefined), [q]);
  const [actionError, setActionError] = useState<string | null>(null);

  const toggle = async (id: number, blocked: boolean) => {
    setActionError(null);
    try {
      await (blocked ? Api.adminUnblock(id) : Api.adminBlock(id));
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    }
  };

  return (
    <Page title={t.admin.usersTitle} hideBack loading={loading && !data}>
      <Input label={t.admin.search} value={q} onChangeText={setQ} autoCapitalize="none" />
      {error ? <Banner tone="danger" text={error} /> : null}
      <ErrorText text={actionError} />
      {data?.map((u) => (
        <Card key={u.id}>
          <StatusLabel text={`#${u.id} · ${t.role[u.role]}${u.isBlocked ? ` · ${t.admin.blocked}` : ''}`} tone={u.isBlocked ? 'danger' : 'info'} />
          <CardTitle>{u.name}</CardTitle>
          <CardText>{[u.phone ? formatPhone(u.phone) : null, u.email].filter(Boolean).join(' · ')} · {t.profile.noShows(u.noShowCount)}</CardText>
          {u.role !== 'ADMIN' ? <Button title={u.isBlocked ? t.admin.unblock : t.admin.block} variant={u.isBlocked ? 'soft' : 'dangerSoft'} onPress={() => void toggle(u.id, u.isBlocked)} /> : null}
        </Card>
      ))}
    </Page>
  );
}
