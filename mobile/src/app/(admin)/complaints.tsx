import { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, EmptyState, Page, Segmented, StatusLabel } from '@/shared/components';
import { formatDateTime } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/** «Жалобы» (Figma, кадр 33): очередь модерации (FR-27). */
export default function ComplaintsScreen() {
  const { t, lang } = useI18n();
  const [status, setStatus] = useState<'NEW' | 'RESOLVED'>('NEW');
  const { data, error, loading, reload } = useLoad(async () => {
    const [list, stats] = await Promise.all([Api.adminComplaints(status), Api.adminStats()]);
    return { list, stats };
  }, [status]);

  return (
    <Page title={t.admin.complaintsTitle} subtitle={data ? t.admin.stats(data.stats.newComplaints, data.stats.openGames) : t.admin.complaintsSubtitle} hideBack loading={loading && !data} onRefresh={() => void reload()}>
      <Segmented options={[{ value: 'NEW', label: t.admin.statusNew }, { value: 'RESOLVED', label: t.admin.statusResolved }]} value={status} onChange={setStatus} />
      {error ? <Banner tone="danger" text={error} /> : null}
      {data?.list.length === 0 ? <EmptyState title={t.common.noData} description={t.admin.complaintsSubtitle} /> : null}
      {data?.list.map((c) => (
        <Card key={c.id}>
          <StatusLabel text={`SG-R${String(c.id).padStart(3, '0')} · ${formatDateTime(c.createdAt, lang)}`} tone={c.status === 'NEW' ? 'warning' : 'success'} />
          <CardTitle>{c.reason.split(':')[0]}</CardTitle>
          <CardText>{t.admin.author}: {c.author.name}</CardText>
          <CardText>{t.admin.target}: {c.targetUser?.name ?? (c.targetMessage ? `«${c.targetMessage.text.slice(0, 60)}»` : c.targetGame ? `#${c.targetGame.id}` : '—')}</CardText>
          <Button title={t.admin.review} variant="soft" onPress={() => router.push(`/admin-complaint/${c.id}` as Href)} />
        </Card>
      ))}
    </Page>
  );
}
