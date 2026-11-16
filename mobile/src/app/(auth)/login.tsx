import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { login } from '@/features/auth';
import { Screen } from '@/shared/components';
import { Button, Input, Logo } from '@/shared/ui';
import { Colors, Typography } from '@/theme';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    try {
      setLoading(true);
      await login({ email: email.trim(), password });
      router.replace('/(tabs)/games' as Href);
    } catch (error) {
      Alert.alert('Не удалось войти', error instanceof Error ? error.message : 'Неизвестная ошибка');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <View style={styles.top}>
          <Logo />
          <View style={styles.formBlock}>
            <View style={styles.intro}>
              <Text style={styles.eyebrow}>ТВОЯ КОМАНДА РЯДОМ</Text>
              <View style={styles.titleBlock}>
                <Text style={styles.title}>Ближе к игре.{`\n`}Ближе к своим.</Text>
                <Text style={styles.subtitle}>Находи матчи рядом, собирай команду и выходи на площадку.</Text>
              </View>
            </View>
            <View style={styles.form}>
              <Input label="Email" value={email} onChangeText={setEmail} placeholder="name@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
              <Input label="Пароль" value={password} onChangeText={setPassword} placeholder="Введите пароль" autoComplete="password" secureTextEntry />
              <Button title={loading ? 'Входим...' : 'Войти'} icon="arrow-right" disabled={loading} onPress={submit} />
              <Pressable onPress={() => router.push('/(auth)/register' as Href)}>
                <Text style={styles.create}>Нет аккаунта? <Text style={styles.link}>Создать аккаунт</Text></Text>
              </Pressable>
              <Text style={styles.security}>🔒 Данные аккаунта не видны другим игрокам</Text>
            </View>
          </View>
        </View>
        <Text style={styles.terms}>Продолжая, ты принимаешь <Text style={styles.link}>условия сервиса</Text> и <Text style={styles.link}>политику конфиденциальности</Text>.</Text>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 40, paddingBottom: 24 },
  top: { gap: 40 },
  formBlock: { gap: 28 },
  intro: { gap: 14 },
  eyebrow: { ...Typography.label, fontWeight: '600', color: Colors.primaryText, letterSpacing: 0.2 },
  titleBlock: { gap: 8 },
  title: { ...Typography.h1, color: Colors.text },
  subtitle: { ...Typography.body, color: Colors.textSecondary },
  form: { gap: 12 },
  create: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center', marginTop: 2 },
  security: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  terms: { ...Typography.caption, color: Colors.textSecondary, lineHeight: 19 },
  link: { color: Colors.primaryText },
});
