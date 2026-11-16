import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { getAccessToken } from '@/shared/api/client';
import { Colors } from '@/theme';

export default function IndexScreen() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    void (async () => {
      const token = await getAccessToken();
      router.replace((token ? '/(tabs)/games' : '/(auth)/login') as Href);
      setChecking(false);
    })();
  }, []);

  return checking ? <View style={styles.root}><ActivityIndicator color={Colors.primary} /></View> : null;
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background } });
