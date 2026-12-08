import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { Me } from '@/shared/api/types';
import { deleteAvatar, uploadAvatar } from '@/shared/api/avatar';
import { Avatar, ErrorText } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useSession } from '@/shared/session';
import { Button } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';

export function AvatarEditor({ user }: { user: Me }) {
  const { t, errorText } = useI18n();
  const { setUser } = useSession();

  const [selected, setSelected] =
    useState<ImagePicker.ImagePickerAsset | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const choose = async () => {
    if (busy) return;

    setError(null);
    setMessage(null);

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        exif: false,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];

      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
        setError(t.profile.avatarTooLarge);
        return;
      }

      setSelected(asset);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const save = async () => {
    if (!selected || busy) return;

    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      setUser(await uploadAvatar(selected));
      setSelected(null);
      setMessage(t.profile.avatarSaved);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;

    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      setUser(await deleteAvatar());
      setSelected(null);
      setMessage(t.profile.avatarDeleted);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t.profile.avatarTitle}</Text>

      {selected ? (
        <Image
          source={{ uri: selected.uri }}
          resizeMode="cover"
          style={styles.preview}
        />
      ) : (
        <Avatar user={user} size={96} />
      )}

      <Text style={styles.hint}>{t.profile.avatarHint}</Text>

      <Button
        title={t.profile.avatarChoose}
        variant="soft"
        disabled={busy}
        onPress={() => void choose()}
      />

      {selected ? (
        <>
          <Button
            title={t.profile.avatarSave}
            disabled={busy}
            onPress={() => void save()}
          />
          <Button
            title={t.profile.avatarCancel}
            variant="soft"
            disabled={busy}
            onPress={() => setSelected(null)}
          />
        </>
      ) : null}

      {user.photoUrl && !selected ? (
        <Button
          title={t.profile.avatarRemove}
          variant="dangerSoft"
          disabled={busy}
          onPress={() => void remove()}
        />
      ) : null}

      {message ? (
        <Text style={styles.success}>{message}</Text>
      ) : null}

      <ErrorText text={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  title: {
    ...Typography.h2,
    color: Colors.text,
    alignSelf: 'flex-start',
  },
  preview: {
    width: 112,
    height: 112,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  hint: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  success: {
    ...Typography.bodyMedium,
    color: Colors.primaryText,
    textAlign: 'center',
  },
});
