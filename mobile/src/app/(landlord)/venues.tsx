import { districtLabel } from '@/shared/format';
import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, EmptyState, Page, StatusLabel } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/** «Мои площадки» (Figma, кадр 28): кабинет арендодателя. */
export default function VenuesScreen() {
  const { t, name } = useI18n();
  const { data, error, loading, reload } = useLoad(() => Api.myVenues());
  return (
    <Page
      title={t.landlord.venuesTitle}
      subtitle={t.landlord.venuesSubtitle}
      hideBack
      loading={loading && !data}
      onRefresh={() => void reload()}
      footer={
        <>
          {data?.length ? <Button title={t.landlord.publishHours} onPress={() => router.push(`/publish-slots?venueId=${data[0].id}` as Href)} /> : null}
          <Button title={t.landlord.addVenue} variant="soft" onPress={() => router.push('/venue-new' as Href)} />
        </>
      }
    >
      {error ? <Banner tone="danger" text={error} /> : null}
      {data?.length === 0 ? <EmptyState title={t.common.noData} description={t.landlord.noVenues} /> : null}
      {data?.map((v) => (
        <Card key={v.id}>
          <StatusLabel text={t.landlord.published} />
          <CardTitle>{v.name}</CardTitle>
          <CardText>{v.address} · {districtLabel(v.district, name)}</CardText>
          <CardText strong>{t.landlord.freeBooked(v.freeSlots, v.bookedSlots)}</CardText>
          <Button title={t.landlord.openSchedule} variant="soft" onPress={() => router.push(`/venue/${v.id}` as Href)} />
          <Button title={t.landlord.deleteVenue} variant="dangerSoft" onPress={() => router.push(`/confirm?action=deleteVenue&id=${v.id}&name=${encodeURIComponent(v.name)}` as Href)} />
        </Card>
      ))}
    </Page>
  );
}
