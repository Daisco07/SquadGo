import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { Icon } from '@/shared/ui';

export function AvatarPicker() {
  return (
    <View style={styles.wrapper}>
      <View style={styles.avatarArea}>
        <View style={styles.avatar}><Icon name="user-round" size={38} /></View>
        <Pressable style={styles.camera}><Icon name="camera" size={16} /></Pressable>
      </View>
      <Text style={styles.action}>Добавить фото</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', gap: 10 },
  avatarArea: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 88, height: 88, borderRadius: Radius.round, backgroundColor: Colors.primarySoft, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  camera: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: Colors.primary, borderWidth: 3, borderColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  action: { ...Typography.label, fontWeight: '600', color: Colors.primaryText },
});
