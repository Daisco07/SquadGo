import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Page, SectionLabel } from '@/shared/components';
import { goBack } from '@/shared/components';
import { dayLabel, venueDate } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { filtersStore, useDictionaries } from '@/shared/store';
import { Button, Chip, Input } from '@/shared/ui';
import { CityDistrictPicker } from '@/features/location/CityDistrictPicker';
import { Spacing } from '@/theme';

/** Фильтры ленты (Figma, кадр 7; FR-04): город, район, вид спорта, дата, цена. */
export default function FiltersScreen() {
  const { t, lang, name } = useI18n();
  const current = filtersStore.useValue();
  const { sports } = useDictionaries();
  const [place, setPlace] = useState<{ city?: string; districtId?: number }>({ city: current.city, districtId: current.districtId });
  const [sportId, setSportId] = useState(current.sportId);
  const [date, setDate] = useState(current.date);
  const [from, setFrom] = useState(current.priceMin ? String(current.priceMin) : '');
  const [to, setTo] = useState(current.priceMax ? String(current.priceMax) : '');
  const priceError = from && to && Number(from) > Number(to) ? t.filters.priceError : undefined;
  const days = Array.from({ length: 7 }, (_, i) => venueDate(i));

  const apply = () => {
    filtersStore.set({ city: place.city, districtId: place.districtId, sportId, date, priceMin: from ? Number(from) : undefined, priceMax: to ? Number(to) : undefined });
    goBack();
  };

  return (
    <Page
      title={t.filters.title}
      subtitle={t.filters.subtitle}
      footer={
        <>
          <Button title={t.filters.show} disabled={Boolean(priceError)} onPress={apply} />
          <Button title={t.filters.reset} variant="soft" onPress={() => { filtersStore.reset(); goBack(); }} />
        </>
      }
    >
      <CityDistrictPicker allowAll city={place.city} districtId={place.districtId} onChange={setPlace} />
      <SectionLabel>{t.filters.sport}</SectionLabel>
      <View style={styles.chips}>
        <Chip label={t.common.all} selected={!sportId} onPress={() => setSportId(undefined)} />
        {sports.map((s) => <Chip key={s.id} label={name(s)} selected={sportId === s.id} onPress={() => setSportId(s.id)} />)}
      </View>
      <SectionLabel>{t.filters.date}</SectionLabel>
      <View style={styles.chips}>
        <Chip label={t.filters.anyDate} selected={!date} onPress={() => setDate(undefined)} />
        {days.map((d, i) => <Chip key={d} label={i === 0 ? t.filters.today : i === 1 ? t.filters.tomorrow : dayLabel(d, lang)} selected={date === d} onPress={() => setDate(d)} />)}
      </View>
      <View style={styles.row}>
        <View style={styles.flex}><Input label={t.filters.priceFrom} keyboardType="number-pad" value={from} onChangeText={(v) => setFrom(v.replace(/\D/g, ''))} /></View>
        <View style={styles.flex}><Input label={t.filters.priceTo} keyboardType="number-pad" value={to} onChangeText={(v) => setTo(v.replace(/\D/g, ''))} error={priceError} /></View>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  row: { flexDirection: 'row', gap: Spacing.md },
  flex: { flex: 1 },
});
