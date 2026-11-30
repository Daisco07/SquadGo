import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, type Href } from 'expo-router';
import { homeFor, useSession } from '@/shared/session';
import { Colors } from '@/theme';

/** Проверка сессии и маршрутизация по роли (диаграмма 03). */
export default function Index() {
  const { user, ready } = useSession();
  if (!ready) return <View style={styles.root}><ActivityIndicator color={Colors.primary} /></View>;
  return <Redirect href={homeFor(user) as Href} />;
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background } });
