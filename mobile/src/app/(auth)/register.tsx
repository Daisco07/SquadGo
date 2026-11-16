import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { register } from '@/features/auth';
import { Screen, StepHeader } from '@/shared/components';
import { Button, Input, Logo } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Проверь данные', 'Укажи имя, корректный email и пароль минимум из 8 символов.');
      return;
    }
    try {
      setLoading(true);
      await register({ firstName: name.trim(), email: email.trim(), password });
      router.push('/(onboarding)/select-role' as Href);
    } catch (error) {
      Alert.alert('Не удалось создать аккаунт', error instanceof Error ? error.message : 'Неизвестная ошибка');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <StepHeader step="01 / 03" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.content}>
        <Logo width={150} />
        <View style={styles.heading}>
          <Text style={styles.title}>Создай аккаунт</Text>
          <Text style={styles.subtitle}>Пара данных — и можно собирать команду.</Text>
        </View>
        <View style={styles.form}>
          <Input label="Имя" value={name} onChangeText={setName} placeholder="Алексей" />
          <Input label="Email" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" />
          <Input label="Пароль" value={password} onChangeText={setPassword} placeholder="Минимум 8 символов" secureTextEntry />
          <Button title={loading ? 'Создаём...' : 'Продолжить'} icon="arrow-right" disabled={loading} onPress={submit} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingVertical: 28, gap: 28 },
  heading: { gap: 8 },
  title: { ...Typography.h1, color: Colors.text },
  subtitle: { ...Typography.body, color: Colors.textSecondary },
  form: { gap: 16 },
});
