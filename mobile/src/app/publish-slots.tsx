import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, ErrorText, goBack, Page, SectionLabel } from '@/shared/components';
import { dayLabel, formatPrice, venueDate, venueIso } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button, Chip, Input } from '@/shared/ui';
import { Spacing } from '@/theme';

const toMin = (v: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** «Свободные часы» (Figma, кадр 30; UC-06, FR-10): публикация интервала с ценой часа. */
export default function PublishSlotsScreen() {
  const params = useLocalSearchParams<{ venueId?: string; date?: string }>();
  const { t, lang, errorText } = useI18n();
  const { data: venues } = useLoad(() => Api.myVenues());
  const [venueId, setVenueId] = useState(params.venueId ? Number(params.venueId) : undefined);
  const [date, setDate] = useState(params.date ?? venueDate(1));
  const [start, setStart] = useState('18:00');
  const [end, setEnd] = useState('19:30');
  const [price, setPrice] = useState('20000');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const a = toMin(start);
  const b = toMin(end);
  const timeOk = a !== null && b !== null && b > a;
  const hoursCount = timeOk ? (b! - a!) / 60 : 0;
  const days = Array.from({ length: 14 }, (_, i) => venueDate(i));
  const selected = venueId ?? venues?.[0]?.id;

  const publish = async () => {
    setError(null);
    setDone(null);
    try {
      await Api.publishSlot(selected!, { startTime: venueIso(date, start), endTime: venueIso(date, end), pricePerHour: Number(price) });
      setDone(`${dayLabel(date, lang)} · ${start}–${end}`);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Page
      title={t.landlord.publishTitle}
      subtitle={t.landlord.publishSubtitle}
      footer={
        <>
          <Button title={t.landlord.publish} disabled={!selected || !timeOk || !(Number(price) > 0)} onPress={() => void publish()} />
          {done ? <Button title={t.common.done} variant="soft" onPress={() => goBack()} /> : null}
        </>
      }
    >
      <SectionLabel>{t.landlord.venue}</SectionLabel>
      <View style={styles.chips}>{venues?.map((v) => <Chip key={v.id} label={v.name} selected={selected === v.id} onPress={() => setVenueId(v.id)} />)}</View>
      <SectionLabel>{t.landlord.day}</SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {days.map((d) => <Chip key={d} label={dayLabel(d, lang)} selected={d === date} onPress={() => setDate(d)} />)}
      </ScrollView>
      <View style={styles.row}>
        <View style={styles.flex}><Input label={t.landlord.start} value={start} onChangeText={setStart} placeholder="18:00" error={!timeOk ? t.landlord.timeError : undefined} /></View>
        <View style={styles.flex}><Input label={t.landlord.end} value={end} onChangeText={setEnd} placeholder="19:30" /></View>
      </View>
      <Input label={t.landlord.pricePerHour} keyboardType="number-pad" value={price} onChangeText={(v) => setPrice(v.replace(/\D/g, ''))} />
      <Card>
        <CardTitle>{t.landlord.check}</CardTitle>
        <CardText>{dayLabel(date, lang)} · {start}–{end}</CardText>
        <CardText strong>{timeOk ? `${t.common.hours(hoursCount)} × ${formatPrice(Number(price) || 0)} = ${formatPrice(Math.round(hoursCount * (Number(price) || 0)))}` : '—'}</CardText>
      </Card>
      <Banner text={t.landlord.publishNote} />
      {done ? <Banner tone="success" text={`✓ ${done}`} /> : null}
      <ErrorText text={error} />
    </Page>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }, row: { flexDirection: 'row', gap: Spacing.md }, flex: { flex: 1 } });
