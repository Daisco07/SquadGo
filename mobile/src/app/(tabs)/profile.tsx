import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { logout, type SessionUser } from '@/features/auth';
import { getMe } from '@/features/users';
import { Screen } from '@/shared/components';
import { Button, Chip, Icon } from '@/shared/ui';
import { Colors, Radius, Typography } from '@/theme';

export default function ProfileScreen() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void getMe()
      .then(setUser)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Не удалось загрузить профиль'));
  }, []);

  const signOut = async () => { await logout(); router.replace('/(auth)/login' as Href); };
  if (error) {
    return (
      <Screen contentStyle={styles.errorState}>
        <Text style={styles.body}>{error}</Text>
        <Button title="Выйти" variant="secondary" onPress={() => void signOut()} />
      </Screen>
    );
  }
  if (!user) return <Screen contentStyle={styles.center}><ActivityIndicator color={Colors.primary} /></Screen>;

  return (
    <Screen scroll contentStyle={styles.content}>
      <Text style={styles.title}>Профиль</Text>
      <View style={styles.card}>
        <View style={styles.avatar}><Icon name="user-round" size={38} /></View>
        <View style={styles.info}>
          <Text style={styles.name}>{[user.firstName, user.lastName].filter(Boolean).join(' ')}</Text>
          <Text style={styles.role}>{user.role === 'LANDLORD' ? 'Арендодатель' : 'Игрок'}</Text>
          <Text style={styles.meta}>{[user.city, user.district].filter(Boolean).join(' · ') || 'Город не указан'}</Text>
          <View style={styles.chips}>{user.sports.map((sport) => <Chip key={sport} label={sport} selected compact />)}{user.level ? <Chip label={user.level} compact /> : null}</View>
        </View>
      </View>
      <View style={styles.about}><Text style={styles.sectionTitle}>О себе</Text><Text style={styles.body}>{user.bio || 'Описание пока не заполнено.'}</Text></View>
      <Button title="Выйти" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' }, errorState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 20 }, content: { padding: 20, gap: 20, paddingBottom: 32 }, title: { ...Typography.h1, color: Colors.text },
  card: { flexDirection: 'row', gap: 16, padding: 18, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg }, avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.primarySoft, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 7 }, name: { ...Typography.h2, color: Colors.text }, role: { ...Typography.label, fontWeight: '600', color: Colors.primaryText }, meta: { ...Typography.label, color: Colors.textSecondary }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  about: { gap: 8, padding: 18, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg }, sectionTitle: { fontSize: 16, fontWeight: '600', color: Colors.text }, body: { ...Typography.body, color: Colors.textSecondary },
});
