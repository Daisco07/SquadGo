import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import type { VenueSlot } from '@/shared/api/types';
import { Banner, Card, CardText, CardTitle, Page } from '@/shared/components';
import { districtLabel, formatDay, formatPrice, formatRange } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { createGameStore } from '@/shared/store';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/**
 * Player-facing venue details.
 * Venue existence is independent from published availability.
 */
export default function PublicVenueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const venueId = Number(id);
  const { t, lang, name } = useI18n();

  const { data, error, loading, reload } = useLoad(async () => {
    if (!Number.isInteger(venueId) || venueId <= 0) {
      throw new Error('Invalid venue ID');
    }

    const [venue, slots] = await Promise.all([
      Api.venue(venueId),
      Api.venueSlots(venueId, { days: 14 }),
    ]);

    return { venue, slots };
  }, [venueId]);

  const slots = (data?.slots ?? []).filter(
    (slot) =>
      slot.status === 'PUBLISHED' &&
      new Date(slot.startTime).getTime() > Date.now(),
  );

  const selectSlot = (slot: VenueSlot) => {
    if (!data) return;

    const durationHours =
      (new Date(slot.endTime).getTime() -
        new Date(slot.startTime).getTime()) /
      3_600_000;

    createGameStore.set({
      slot: {
        id: slot.id,
        startTime: slot.startTime,
        endTime: slot.endTime,
        pricePerHour: slot.pricePerHour,
        rentTotal:
          Math.round(slot.pricePerHour * durationHours * 100) / 100,
        venue: data.venue,
      },
    });

    router.push('/create-game' as Href);
  };

  return (
    <Page
      title={data?.venue.name ?? t.feed.venuesTitle}
      subtitle={
        data
          ? `${data.venue.address} · ${districtLabel(data.venue.district, name)}`
          : undefined
      }
      fallback={'/(player)/feed' as Href}
      loading={loading && !data}
      onRefresh={() => void reload()}
    >
      {error ? <Banner tone="danger" text={error} /> : null}

      {data && slots.length === 0 ? (
        <Card>
          <CardText>{t.feed.venueNoHours}</CardText>
        </Card>
      ) : null}

      {slots.map((slot) => (
        <Card key={slot.id}>
          <CardTitle>
            {formatDay(slot.startTime, lang)} ·{' '}
            {formatRange(slot.startTime, slot.endTime)}
          </CardTitle>
          <CardText>
            {formatPrice(slot.pricePerHour)} {t.common.perHour}
          </CardText>
          <Button
            title={t.feed.venueChooseHours}
            onPress={() => selectSlot(slot)}
          />
        </Card>
      ))}
    </Page>
  );
}
