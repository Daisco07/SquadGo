import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { ApiError } from '@/shared/api/client';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, Page, SectionLabel, SelectField } from '@/shared/components';
import { formatDay, formatPrice, formatRange } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { createGameStore, useDictionaries } from '@/shared/store';
import { Button, Chip, Input } from '@/shared/ui';
import { Spacing } from '@/theme';

/**
 * «Создать игру» (Figma, кадр 17; UC-03): вид спорта, часы площадки, места, минимальный состав, цена.
 * Название не вводится — оно собирается из вида спорта и площадки (модель данных, прототип недели 10).
 */
export default function CreateGameScreen() {
  const { t, lang, name, errorText } = useI18n();
  const { sports } = useDictionaries();
  const draft = createGameStore.useValue();
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!draft.sportId && sports[0]) createGameStore.set({ sportId: sports[0].id });
  }, [draft.sportId, sports]);

  const seats = Number(draft.seatsTotal ?? '10');
  const min = draft.minPlayers ? Number(draft.minPlayers) : seats;
  // Предлагаемая цена: аренда часов, поделённая на число мест (с округлением до 100 ₸). Её можно изменить.
  const suggested = draft.slot ? String(Math.ceil(draft.slot.rentTotal / Math.max(seats, 1) / 100) * 100) : '';
  const priceText = draft.pricePerSeat ?? suggested;
  const price = Number(priceText);
  const local: string[] = [];
  if (!draft.slot) local.push(t.create.needSlot);
  if (!Number.isInteger(seats) || seats < 2 || seats > 100) local.push(t.create.seatsError);
  if (!Number.isInteger(min) || min < 1 || min > seats) local.push(t.create.minError);
  if (!price || price <= 0) local.push(t.create.priceError);

  const submit = async () => {
    if (local.length || !draft.slot || !draft.sportId) return setErrors(local);
    setBusy(true);
    setErrors([]);
    try {
      const game = await Api.createGame({ venueSlotId: draft.slot.id, sportId: draft.sportId, seatsTotal: seats, minPlayers: min, pricePerSeat: price });
      createGameStore.reset();
      router.replace(`/game/${game.id}` as Href);
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'INSUFFICIENT_FUNDS' || e.code === 'CARD_REQUIRED')) setErrors([errorText(e)]);
      else setErrors([errorText(e)]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title={t.create.title}
      subtitle={t.create.subtitle}
      footer={<Button title={busy ? t.create.creating : t.create.submit} disabled={busy} onPress={() => void submit()} />}
    >
      <SectionLabel>{t.create.sport}</SectionLabel>
      <View style={styles.chips}>
        {sports.map((s) => <Chip key={s.id} label={name(s)} selected={draft.sportId === s.id} onPress={() => createGameStore.set({ sportId: s.id })} />)}
      </View>
      <SelectField
        label={t.create.slot}
        value={draft.slot ? `${draft.slot.venue.name} · ${formatDay(draft.slot.startTime, lang)} · ${formatRange(draft.slot.startTime, draft.slot.endTime)}` : t.create.chooseSlot}
        onPress={() => router.push('/pick-slot' as Href)}
      />
      {draft.slot ? <Banner text={t.create.rent(formatPrice(draft.slot.rentTotal))} /> : null}
      <Input label={t.create.seats} keyboardType="number-pad" value={draft.seatsTotal ?? '10'} onChangeText={(v) => createGameStore.set({ seatsTotal: v.replace(/\D/g, '') })} />
      <Input label={t.create.min} keyboardType="number-pad" value={draft.minPlayers ?? ''} placeholder={String(seats || '')} onChangeText={(v) => createGameStore.set({ minPlayers: v.replace(/\D/g, '') })} />
      <CardText>{t.create.minHint}</CardText>
      <Input label={t.create.price} keyboardType="number-pad" value={priceText} placeholder="3500" onChangeText={(v) => createGameStore.set({ pricePerSeat: v.replace(/\D/g, '') })} />
      <Banner tone="warning" text={t.create.hint} />
      {errors.length ? (
        // Кадр 38 «Проверь параметры»: игра не создана, ошибки показываются списком.
        <Card tone="danger">
          <CardTitle>{t.create.errorsTitle}</CardTitle>
          <CardText>{t.create.errorsSubtitle}</CardText>
          {errors.map((e) => <CardText key={e} strong>• {e}</CardText>)}
        </Card>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm } });
