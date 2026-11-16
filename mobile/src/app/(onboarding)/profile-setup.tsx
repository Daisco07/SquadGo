import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { AvatarPicker } from '@/features/onboarding';
import { updateMe } from '@/features/users';
import { Screen, SelectField, StepHeader } from '@/shared/components';
import { Button, Chip, Input } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

const sports = ['⚽ Футбол', '🏀 Баскетбол', '🏐 Волейбол'];
const levels = ['Новичок', 'Любитель', 'Продвинутый', 'Профи'];

export default function ProfileSetupScreen() {
  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const [city] = useState('Алматы');
  const [district] = useState('Бостандыкский район');
  const [bio, setBio] = useState('');
  const [selectedSports, setSelectedSports] = useState<string[]>(['⚽ Футбол']);
  const [level, setLevel] = useState('Любитель');
  const [loading, setLoading] = useState(false);

  const toggleSport = (sport: string) => setSelectedSports((current) => current.includes(sport) ? current.filter((item) => item !== sport) : [...current, sport]);

  const submit = async () => {
    if (!name.trim()) {
      Alert.alert('Укажи имя');
      return;
    }
    try {
      setLoading(true);
      await updateMe({ firstName: name.trim(), lastName: surname.trim(), city, district, bio: bio.trim(), sports: selectedSports, level });
      router.replace('/(tabs)/games' as Href);
    } catch (error) {
      Alert.alert('Не удалось сохранить профиль', error instanceof Error ? error.message : 'Неизвестная ошибка');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <StepHeader step="03 / 03" />
      <View style={styles.content}>
        <View style={styles.intro}>
          <View style={styles.progress}><View style={styles.progressPart} /><View style={styles.progressPart} /><View style={styles.progressPart} /></View>
          <View style={styles.heading}><Text style={styles.title}>Давай знакомиться</Text><Text style={styles.subtitle}>Расскажи немного о себе, чтобы найти подходящую команду.</Text></View>
        </View>
        <AvatarPicker />
        <View style={styles.fields}>
          <Input label="Имя" value={name} onChangeText={setName} placeholder="Алексей" />
          <Input label="Фамилия" value={surname} onChangeText={setSurname} placeholder="Морозов" />
          <SelectField label="Город" value={city} />
          <SelectField label="Район" value={district} />
        </View>
        <View style={styles.section}>
          <View style={styles.sectionHeadingRow}><Text style={styles.sectionTitle}>Во что играешь?</Text><Text style={styles.hint}>Можно несколько</Text></View>
          <View style={styles.chips}>{sports.map((sport) => <Chip key={sport} label={sport} selected={selectedSports.includes(sport)} onPress={() => toggleSport(sport)} />)}</View>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Твой уровень</Text>
          <View style={styles.chips}>{levels.map((item) => <Chip key={item} label={item} selected={level === item} onPress={() => setLevel(item)} />)}</View>
          <Text style={styles.hint}>Поможет подобрать матчи с равными по силе.</Text>
        </View>
        <View style={styles.bio}><Input label="Биография · необязательно" value={bio} onChangeText={setBio} multiline maxLength={300} /><Text style={styles.counter}>{bio.length} / 300</Text></View>
        <View style={styles.finish}><Button title={loading ? 'Сохраняем...' : 'Готово, к матчам'} icon="arrow-right" disabled={loading} onPress={submit} /><Text style={styles.finishNote}>Всё можно изменить в профиле</Text></View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 32, gap: 28 }, intro: { gap: 20 }, progress: { flexDirection: 'row', gap: 6 },
  progressPart: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.primary }, heading: { gap: 8 }, title: { ...Typography.h1, color: Colors.text },
  subtitle: { ...Typography.body, color: Colors.textSecondary }, fields: { gap: 16 }, section: { gap: 12 }, sectionHeadingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, lineHeight: 19, fontWeight: '600', color: Colors.text }, hint: { ...Typography.caption, color: Colors.textSecondary }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bio: { gap: 8 }, counter: { ...Typography.label, color: Colors.textSecondary, textAlign: 'right' }, finish: { gap: 12 }, finishNote: { ...Typography.label, color: Colors.textSecondary, textAlign: 'center' },
});
