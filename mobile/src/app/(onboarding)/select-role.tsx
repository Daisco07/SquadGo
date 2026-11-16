import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { RoleCard } from '@/features/onboarding';
import { updateMe } from '@/features/users';
import { Screen, StepHeader } from '@/shared/components';
import { Button } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

type Role = 'PLAYER' | 'LANDLORD';

export default function SelectRoleScreen() {
  const [role, setRole] = useState<Role>('PLAYER');
  const [loading, setLoading] = useState(false);
  const title = role === 'PLAYER' ? 'Продолжить как игрок' : 'Продолжить как арендодатель';

  const submit = async () => {
    try {
      setLoading(true);
      await updateMe({ role });
      router.push('/(onboarding)/profile-setup' as Href);
    } catch (error) {
      Alert.alert('Не удалось сохранить роль', error instanceof Error ? error.message : 'Неизвестная ошибка');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <StepHeader step="02 / 03" />
      <View style={styles.content}>
        <View style={styles.top}>
          <View style={styles.heading}>
            <Text style={styles.title}>Выберите роль пользователя</Text>
            <Text style={styles.subtitle}>Определите, как вы будете использовать SquadGo.</Text>
          </View>
          <View style={styles.cards}>
            <RoleCard title="Я игрок" description="Нахожу матчи, занимаю место и играю с командой" selected={role === 'PLAYER'} onPress={() => setRole('PLAYER')} />
            <RoleCard title="Я арендодатель" description="Сдаю площадки и управляю бронированиями" selected={role === 'LANDLORD'} onPress={() => setRole('LANDLORD')} />
          </View>
        </View>
        <View style={styles.bottom}>
          <Button title={loading ? 'Сохраняем...' : title} icon="arrow-right" disabled={loading} onPress={submit} />
          <Text style={styles.note}>Роль можно изменить позже в профиле</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 20 },
  top: { gap: 24 }, heading: { gap: 8 },
  title: { ...Typography.h1, color: Colors.text }, subtitle: { ...Typography.body, color: Colors.textSecondary },
  cards: { gap: 14 }, bottom: { gap: 12 }, note: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
});
