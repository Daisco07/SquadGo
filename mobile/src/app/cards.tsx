import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, EmptyState, Page, StatusLabel } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/** «Способы оплаты» (Figma, кадр 10). Карты хранит шлюз, у SquadGo — только токен (NFR-02). */
export default function CardsScreen() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useLoad(() => Api.cards());
  return (
    <Page
      title={t.cards.title}
      subtitle={t.cards.subtitle}
      loading={loading && !data}
      footer={
        <>
          <Button title={t.cards.add} onPress={() => router.push('/add-card' as Href)} />
          <Banner text={t.cards.gatewayNote} />
        </>
      }
    >
      {error ? <Banner tone="danger" text={error} /> : null}
      {data?.length === 0 ? <EmptyState title={t.cards.empty} description={t.cards.gatewayNote} /> : null}
      {data?.map((c) => (
        <Card key={c.id}>
          {c.primary ? <StatusLabel text={t.cards.ready} /> : null}
          <CardTitle>•••• {c.last4}</CardTitle>
          <CardText>{c.primary ? t.cards.primary : t.cards.saved}</CardText>
          {c.primary ? null : <Button title={t.cards.makePrimary} variant="soft" onPress={() => void Api.makePrimary(c.id).then(reload)} />}
          <Button title={t.cards.remove} variant="dangerSoft" onPress={() => void Api.detachCard(c.id).then(reload)} />
        </Card>
      ))}
    </Page>
  );
}
