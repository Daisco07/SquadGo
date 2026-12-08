import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { Api } from '@/shared/api/endpoints';
import { Avatar, Banner, Card, CardText, CardTitle, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';
import { Colors, Spacing, Typography } from '@/theme';

export default function FriendsScreen() {
  const { t, errorText } = useI18n();
  const { data, error, loading, reload } = useLoad(() => Api.friends());
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const mutate = async (id: number, operation: () => Promise<unknown>) => {
    setBusyId(id);
    setActionError(null);
    try {
      await operation();
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  const remove = (id: number, confirm: boolean) => {
    const run = () => void mutate(id, () => Api.friendRemove(id));
    if (!confirm) return run();

    if (Platform.OS === 'web') {
      if (window.confirm(t.friends.removeConfirm)) run();
    } else {
      Alert.alert(t.friends.remove, t.friends.removeConfirm, [
        { text: t.common.cancel, style: 'cancel' },
        { text: t.friends.remove, style: 'destructive', onPress: run },
      ]);
    }
  };

  if (!data) {
    return (
      <Page title={t.friends.title} loading={loading}>
        {error ? <Banner tone="danger" text={error} /> : null}
      </Page>
    );
  }

  const sections = [
    { key: 'incoming', title: t.friends.incoming, items: data.incoming },
    { key: 'friends', title: t.friends.myFriends, items: data.friends },
    { key: 'outgoing', title: t.friends.outgoing, items: data.outgoing },
  ] as const;

  return (
    <Page
      title={t.friends.title}
      subtitle={t.friends.subtitle}
      onRefresh={() => void reload()}
    >
      {error ? <Banner tone="danger" text={error} /> : null}
      {actionError ? <Banner tone="danger" text={actionError} /> : null}
      {sections.map((section) => (
        <Card key={section.key}>
          <CardTitle>{section.title} · {section.items.length}</CardTitle>
          {!section.items.length ? (
            <CardText>{t.friends.empty}</CardText>
          ) : null}

          {section.items.map((entry) => (
            <View key={entry.user.id} style={styles.item}>
              <View style={styles.person}>
                <Avatar user={entry.user} size={44} />
                <View style={styles.personInfo}>
                  <Text style={styles.name}>{entry.user.name}</Text>
                  <Text style={styles.rating}>
                    {t.friends.rating}: {entry.user.rating ?? '—'}
                  </Text>
                </View>
              </View>

              {section.key === 'incoming' ? (
                <View style={styles.actions}>
                  <Button
                    title={t.friends.accept}
                    disabled={busyId !== null}
                    onPress={() => void mutate(
                      entry.user.id,
                      () => Api.friendAccept(entry.user.id),
                    )}
                  />
                  <Button
                    title={t.friends.decline}
                    variant="dangerSoft"
                    disabled={busyId !== null}
                    onPress={() => remove(entry.user.id, false)}
                  />
                </View>
              ) : null}

              {section.key === 'friends' ? (
                <Button
                  title={t.friends.remove}
                  variant="dangerSoft"
                  disabled={busyId !== null}
                  onPress={() => remove(entry.user.id, true)}
                />
              ) : null}

              {section.key === 'outgoing' ? (
                <Button
                  title={t.friends.cancelRequest}
                  variant="soft"
                  disabled={busyId !== null}
                  onPress={() => remove(entry.user.id, false)}
                />
              ) : null}
            </View>
          ))}
        </Card>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  item: {
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  personInfo: { flex: 1, gap: 4 },
  name: { ...Typography.bodyMedium, color: Colors.text },
  rating: { ...Typography.label, color: Colors.textSecondary },
  actions: { gap: Spacing.sm },
});