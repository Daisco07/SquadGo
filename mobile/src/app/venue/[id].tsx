import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, EmptyState, ErrorText, Page, StatusLabel } from '@/shared/components';
import { districtLabel, dayLabel, formatPrice, formatRange, venueDate } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button, Chip } from '@/shared/ui';
import { Spacing } from '@/theme';

/** «Площадка и расписание» (Figma, кадр 29): свободные часы снимаются, занятые — отменяются с игрой (FR-22). */
export default function VenueScheduleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const venueId = Number(id);
  const { t, lang, name, errorText } = useI18n();
  const [date, setDate] = useState(venueDate(1));
  const { data, error, loading, reload } = useLoad(async () => {
    const [venue, slots] = await Promise.all([Api.venue(venueId), Api.venueSlots(venueId, { date })]);
    return { venue, slots };
  }, [venueId, date]);
  const [actionError, setActionError] = useState<string | null>(null);
  const days = Array.from({ length: 10 }, (_, i) => venueDate(i));

  const withdraw = async (slotId: number) => {
    setActionError(null);
    try {
      await Api.withdrawSlot(slotId);
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    }
  };

  return (
    <Page
      title={t.landlord.scheduleTitle}
      subtitle={data ? `${data.venue.name} · ${districtLabel(data.venue.district, name)} · UTC+5` : undefined}
      loading={loading && !data}
      footer={
        <>
          <Button title={t.landlord.publishHours} onPress={() => router.push(`/publish-slots?venueId=${venueId}&date=${date}` as Href)} />
          {data ? <Button title={t.landlord.deleteVenue} variant="dangerSoft" onPress={() => router.push(`/confirm?action=deleteVenue&id=${venueId}&name=${encodeURIComponent(data.venue.name)}` as Href)} /> : null}
        </>
      }
    >
      {error ? <Banner tone="danger" text={error} /> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {days.map((d) => <Chip key={d} label={dayLabel(d, lang)} selected={d === date} onPress={() => setDate(d)} />)}
      </ScrollView>
      {data?.slots.filter((s) => s.status !== 'WITHDRAWN').length === 0 ? <EmptyState title={t.common.noData} description={t.landlord.noSlots} /> : null}
      {data?.slots.filter((s) => s.status !== 'WITHDRAWN').map((s) => (
        <Card key={s.id}>
          <StatusLabel text={s.game ? t.landlord.slotBooked : t.landlord.slotPublished} tone={s.game ? 'warning' : 'info'} />
          <CardTitle>{formatRange(s.startTime, s.endTime)} · {s.game ? `${name(s.game.sport)} ${s.game.seatsTaken}/${s.game.seatsTotal}` : t.landlord.slotFree}</CardTitle>
          <CardText>{formatPrice(s.pricePerHour)} {t.common.perHour}</CardText>
          {s.game ? (
            <Button title={t.landlord.cancelBooked} variant="dangerSoft" onPress={() => router.push(`/cancel-slot?slotId=${s.id}&gameId=${s.game!.id}&seats=${s.game!.seatsTaken}&price=${s.game!.pricePerSeat}&range=${encodeURIComponent(formatRange(s.startTime, s.endTime))}` as Href)} />
          ) : (
            <Button title={t.landlord.withdraw} variant="soft" onPress={() => void withdraw(s.id)} />
          )}
        </Card>
      ))}
      <ErrorText text={actionError} />
    </Page>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', gap: Spacing.sm } });
