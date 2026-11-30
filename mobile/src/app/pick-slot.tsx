import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import type { AvailableSlot } from '@/shared/api/types';
import { Banner, Card, CardText, CardTitle, EmptyState, goBack, Page, SectionLabel } from '@/shared/components';
import { dayLabel, districtLabel, formatPrice, formatRange, venueDate } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { createGameStore } from '@/shared/store';
import { useLoad } from '@/shared/useLoad';
import { Chip } from '@/shared/ui';
import { CityDistrictPicker } from '@/features/location/CityDistrictPicker';
import { Colors, Radius, Spacing, Typography } from '@/theme';

/** «Площадка и время» (Figma, кадр 18; UC-12): опубликованные свободные часы арендодателей. */
export default function PickSlotScreen() {
  const { t, lang, name } = useI18n();
  const [date, setDate] = useState(venueDate(1));
  const [place, setPlace] = useState<{ city?: string; districtId?: number }>({});
  const { data, error, loading } = useLoad(() => Api.availableSlots({ date, ...place }), [date, place.city, place.districtId]);
  const days = Array.from({ length: 7 }, (_, i) => venueDate(i));

  // Группируем часы по площадкам.
  const byVenue = new Map<number, AvailableSlot[]>();
  for (const s of data ?? []) byVenue.set(s.venue.id, [...(byVenue.get(s.venue.id) ?? []), s]);

  const pick = (slot: AvailableSlot) => {
    createGameStore.set({ slot });
    goBack('/create-game' as Href);
  };

  return (
    <Page title={t.slots.title} subtitle={t.slots.subtitle}>
      <CityDistrictPicker allowAll city={place.city} districtId={place.districtId} onChange={setPlace} />
      <SectionLabel>{t.filters.date}</SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {days.map((d) => <Chip key={d} label={dayLabel(d, lang)} selected={date === d} onPress={() => setDate(d)} />)}
      </ScrollView>
      {error ? <Banner tone="danger" text={error} /> : null}
      {!loading && !byVenue.size ? <EmptyState title={t.common.noData} description={t.slots.empty} /> : null}
      {[...byVenue.values()].map((slots) => (
        <Card key={slots[0].venue.id}>
          <CardTitle>{slots[0].venue.name}</CardTitle>
          <CardText>{slots[0].venue.address} · {districtLabel(slots[0].venue.district, name)}</CardText>
          {slots.map((s) => (
            <Pressable key={s.id} onPress={() => pick(s)} style={({ pressed }) => [styles.slot, pressed && styles.pressed]}>
              <Text style={styles.slotText}>{formatRange(s.startTime, s.endTime)} · {t.slots.free}</Text>
              <Text style={styles.slotPrice}>{formatPrice(s.pricePerHour)} {t.common.perHour}</Text>
            </Pressable>
          ))}
        </Card>
      ))}
      <View />
    </Page>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: Spacing.sm },
  slot: { minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.borderStrong, paddingHorizontal: Spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.surface },
  pressed: { backgroundColor: Colors.primarySoft },
  slotText: { ...Typography.bodyMedium, color: Colors.primaryText, fontWeight: '600' },
  slotPrice: { ...Typography.label, color: Colors.textSecondary },
});
