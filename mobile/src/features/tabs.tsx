import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, Tabs, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Role } from '@/shared/api/types';
import { homeFor, useSession } from '@/shared/session';
import { Icon, type IconName } from '@/shared/ui';
import { Colors } from '@/theme';

/** Нижняя панель вкладок (Figma, «Навигация и ритм») с проверкой роли: интерфейс зависит от роли (FR-02). */
export function RoleTabs({ role, tabs }: { role: Role; tabs: Array<{ name: string; title: string; icon: IconName }> }) {
  const { user, ready } = useSession();
  const insets = useSafeAreaInsets();
  if (!ready) return <View style={styles.loading}><ActivityIndicator color={Colors.primary} /></View>;
  if (!user || user.role !== role) return <Redirect href={homeFor(user) as Href} />;
  if (user.role !== 'ADMIN' && !user.profileCompletedAt) {
    return <Redirect href={'/complete-profile' as Href} />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primaryText,
        tabBarInactiveTintColor: Colors.textSecondary,
        tabBarStyle: { height: 72 + insets.bottom, paddingTop: 8, paddingBottom: insets.bottom + 6, borderTopColor: Colors.borderStrong, backgroundColor: Colors.surface },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title, tabBarIcon: ({ color }) => <Icon name={tab.icon} size={22} tintColor={String(color)} /> }} />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background } });
