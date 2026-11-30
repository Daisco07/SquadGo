import { useLocalSearchParams } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, Page, StatusLabel } from '@/shared/components';
import { formatDateTime, formatPrice } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';

/** Журнал платёжных операций (NFR-10): только дополняется, каждая запись с ключом идемпотентности (NFR-09). */
export default function JournalScreen() {
  const { gameId } = useLocalSearchParams<{ gameId?: string }>();
  const { t, lang } = useI18n();
  const { data, error, loading, reload } = useLoad(() => Api.adminOperations({ gameId: gameId ? Number(gameId) : undefined }), [gameId]);
  return (
    <Page title={t.admin.journalTitle} subtitle={gameId ? `${t.admin.journalSubtitle} · #${gameId}` : t.admin.journalSubtitle} hideBack loading={loading && !data} onRefresh={() => void reload()}>
      {error ? <Banner tone="danger" text={error} /> : null}
      {data?.map((op) => (
        <Card key={op.id}>
          <StatusLabel text={`${op.type} · ${op.status} · ${formatDateTime(op.createdAt, lang)}`} tone={op.status === 'SUCCESS' ? 'success' : 'danger'} />
          <CardText strong>{formatPrice(op.amount)} · {op.bookingId ? `booking #${op.bookingId}` : `payout #${op.payoutId}`}</CardText>
          <CardText>{op.idempotencyKey}</CardText>
        </Card>
      ))}
    </Page>
  );
}
