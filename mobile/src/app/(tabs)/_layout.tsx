import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, Tabs, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAccessToken } from '@/shared/api/client';
import { Icon } from '@/shared/ui';
import { Colors } from '@/theme';

// Иконка 22 (в контейнере ~28) + подпись 16 + внутренние отступы пункта 5/5 + отступы панели 8/6.
const TAB_BAR_CONTENT_HEIGHT = 72;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    void (async () => {
      const token = await getAccessToken();

      if (!token) {
        setAuthorized(false);
        setCheckingAuth(false);
        router.replace('/(auth)/login' as Href);
        return;
      }

      setAuthorized(true);
      setCheckingAuth(false);
    })();
  }, []);

  if (checkingAuth) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={Colors.primary} />
      </View>
    );
  }

  if (!authorized) {
    return null;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primaryText,
        tabBarInactiveTintColor: Colors.textSecondary,
        // Высота = контент панели + нижний системный отступ (жесты / кнопки Android, «домой» на iOS).
        // С жёсткой высотой 68 без учёта отступа подписи вкладок обрезались.
        tabBarStyle: {
          height: TAB_BAR_CONTENT_HEIGHT + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom + 6,
          paddingHorizontal: 12,
          borderTopColor: Colors.borderStrong,
          backgroundColor: Colors.surface,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          lineHeight: 16,
          fontWeight: '500',
        },
      }}
    >
      <Tabs.Screen
        name="games"
        options={{
          title: 'Лента',
          tabBarIcon: ({ color }) => (
            <Icon
              name="layout-grid"
              size={22}
              tintColor={String(color)}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="my-games"
        options={{
          title: 'Мои игры',
          tabBarIcon: ({ color }) => (
            <Icon
              name="calendar-days"
              size={22}
              tintColor={String(color)}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="favorites"
        options={{
          title: 'Избранное',
          tabBarIcon: ({ color }) => (
            <Icon
              name="heart"
              size={22}
              tintColor={String(color)}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Профиль',
          tabBarIcon: ({ color }) => (
            <Icon
              name="user-round"
              size={22}
              tintColor={String(color)}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
});