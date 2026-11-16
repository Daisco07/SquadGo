import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { createGame } from '@/features/games';
import { parseLocalDateTime } from '@/features/games/utils/parseGameTime';
import { getVenues, type Venue } from '@/features/venues';
import { Screen } from '@/shared/components';
import { Button, Chip, Input } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

const sports = ['⚽ Футбол', '🏀 Баскетбол', '🏐 Волейбол'];
const levels = ['Новичок', 'Любитель', 'Продвинутый', 'Профи'];
const durations = [60, 90, 120];

type Errors = Partial<Record<'title' | 'venue' | 'date' | 'seats' | 'price', string>>;

export default function CreateGameScreen() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venuesError, setVenuesError] = useState<string | null>(null);
  const [venuesLoading, setVenuesLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [sport, setSport] = useState(sports[0]);
  const [level, setLevel] = useState(levels[1]);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState(90);
  const [seats, setSeats] = useState('10');
  const [price, setPrice] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getVenues()
      .then((items) => {
        setVenues(items);
        if (items.length === 1) setVenueId(items[0].id);
      })
      .catch((e: unknown) => setVenuesError(e instanceof Error ? e.message : 'Не удалось загрузить площадки'))
      .finally(() => setVenuesLoading(false));
  }, []);

  const submit = async () => {
    const next: Errors = {};
    const startAt = parseLocalDateTime(date, time);
    const seatsTotal = Number(seats);
    const pricePerSeat = Number(price || '0');

    if (!title.trim()) next.title = 'Укажи название';
    if (!venueId) next.venue = 'Выбери площадку';
    if (!startAt) next.date = 'Формат: 20.11.2026 и 19:00';
    else if (startAt <= new Date()) next.date = 'Игра должна начинаться в будущем';
    if (!Number.isInteger(seatsTotal) || seatsTotal < 2) next.seats = 'Минимум 2 игрока (включая тебя)';
    if (!Number.isInteger(pricePerSeat) || pricePerSeat < 0) next.price = 'Цена — целое число ₸';

    setErrors(next);
    if (Object.keys(next).length || !startAt || !venueId) return;

    try {
      setSaving(true);
      const game = await createGame({
        venueId,
        sport,
        title: title.trim(),
        level,
        startAt: startAt.toISOString(),
        endAt: new Date(startAt.getTime() + duration * 60_000).toISOString(),
        seatsTotal,
        pricePerSeat,
      });
      router.replace(`/games/${game.id}` as Href);
    } catch (e) {
      Alert.alert('Не удалось создать игру', e instanceof Error ? e.message : 'Неизвестная ошибка');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.form}>
      <View style={styles.heading}>
        <Text style={styles.title}>Создать игру</Text>
        <Text style={styles.subtitle}>Ты организатор и уже занимаешь одно место в составе.</Text>
      </View>

      <Input label="Название" value={title} onChangeText={setTitle} placeholder="Вечерний футбол 5 × 5" maxLength={120} error={errors.title} />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Вид спорта</Text>
        <View style={styles.chips}>{sports.map((item) => <Chip key={item} label={item} selected={sport === item} onPress={() => setSport(item)} />)}</View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Площадка</Text>
        {venuesLoading
          ? <ActivityIndicator color={Colors.primary} />
          : venuesError
            ? <Text style={styles.error}>{venuesError}</Text>
            : venues.length
              ? <View style={styles.chips}>{venues.map((venue) => <Chip key={venue.id} label={`${venue.name} · ${venue.district}`} selected={venueId === venue.id} onPress={() => setVenueId(venue.id)} />)}</View>
              : <Text style={styles.hint}>Площадок пока нет — их добавляют арендодатели.</Text>}
        {errors.venue ? <Text style={styles.error}>{errors.venue}</Text> : null}
      </View>

      <View style={styles.row}>
        <View style={styles.flex}><Input label="Дата" value={date} onChangeText={setDate} placeholder="20.11.2026" keyboardType="numbers-and-punctuation" /></View>
        <View style={styles.flex}><Input label="Начало" value={time} onChangeText={setTime} placeholder="19:00" keyboardType="numbers-and-punctuation" /></View>
      </View>
      {errors.date ? <Text style={styles.error}>{errors.date}</Text> : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Длительность</Text>
        <View style={styles.chips}>{durations.map((minutes) => <Chip key={minutes} label={`${minutes} мин`} selected={duration === minutes} onPress={() => setDuration(minutes)} />)}</View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Уровень</Text>
        <View style={styles.chips}>{levels.map((item) => <Chip key={item} label={item} selected={level === item} onPress={() => setLevel(item)} />)}</View>
      </View>

      <Input label="Количество игроков" value={seats} onChangeText={setSeats} placeholder="10" keyboardType="number-pad" error={errors.seats} />
      <Input label="Цена за место, ₸" value={price} onChangeText={setPrice} placeholder="2500" keyboardType="number-pad" error={errors.price} />
      <Button title={saving ? 'Создаём...' : 'Создать игру'} disabled={saving} onPress={() => void submit()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { padding: 20, gap: 16, paddingBottom: 32 },
  heading: { gap: 6, marginBottom: 4 },
  title: { ...Typography.h1, color: Colors.text },
  subtitle: { ...Typography.body, color: Colors.textSecondary },
  section: { gap: 10 },
  sectionTitle: { fontSize: 16, lineHeight: 19, fontWeight: '600', color: Colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  hint: { ...Typography.caption, color: Colors.textSecondary },
  error: { ...Typography.label, color: Colors.danger },
});
