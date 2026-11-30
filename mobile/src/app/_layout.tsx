import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nProvider } from '@/shared/i18n';
import { SessionProvider } from '@/shared/session';
import { Colors } from '@/theme';

export default function RootLayout() {
  return (
    <I18nProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        {/* Экраны рисуют свою шапку по макету («‹ Назад» + заголовок), системная не нужна. */}
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }} />
      </SessionProvider>
    </I18nProvider>
  );
}
