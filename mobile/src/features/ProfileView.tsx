import { StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Avatar, Card, CardText, Page, StatusLabel } from '@/shared/components';
import { formatPhone } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useSession } from '@/shared/session';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';
import { Colors, Spacing, Typography } from '@/theme';

/** «Мой профиль» (Figma, кадр 25): роль, рейтинг, число игр и неявок; ссылки по роли. */
export function ProfileView() {
  const { t } = useI18n();
  const { reload, signOut } = useSession();
  const { data: user } = useLoad(() => reload());
  const go = (href: string) => router.push(href as Href);

  if (!user) return <Page title={t.profile.title} hideBack loading />;
  const roleLabel = user.role === 'LANDLORD' ? t.profile.landlord : user.role === 'ADMIN' ? t.profile.admin : t.profile.player;

  return (
    <Page title={t.profile.title} subtitle={t.profile.subtitle} hideBack>
      <Card>
        <StatusLabel text={roleLabel} />
        <View style={styles.row}>
          <Avatar user={user} size={56} />
          <View style={styles.flex}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.meta}>{user.phone ? formatPhone(user.phone) : user.email}</Text>
          </View>
        </View>
        {user.role === 'PLAYER' ? (
          <Text style={styles.stats}>★ {user.rating ?? '—'} · {t.profile.games(user.gamesPlayed)} · {t.profile.noShows(user.noShowCount)}</Text>
        ) : null}
      </Card>
      {user.role === 'PLAYER' ? <Button title={t.friends.title} variant="soft" onPress={() => go('/friends')} /> : null}
      {user.role === 'PLAYER' ? <Button title={t.profile.cards} variant="soft" onPress={() => go('/cards')} /> : null}
      {user.role === 'LANDLORD' ? (
        <>
          <Button title={t.profile.myVenues} variant="soft" onPress={() => go('/(landlord)/venues')} />
          <Button title={t.profile.payouts} variant="soft" onPress={() => go('/(landlord)/payouts')} />
        </>
      ) : null}
      {user.role === 'ADMIN' ? <Button title={t.admin.settingsTitle} variant="soft" onPress={() => go('/admin-settings')} /> : null}
      <Button title={t.profile.settings} variant="soft" onPress={() => go('/settings')} />
      <Card><CardText>{t.settings.privacy}</CardText></Card>
      <Button title={t.profile.signOut} variant="dangerSoft" onPress={() => void signOut().then(() => router.replace('/login' as Href))} />
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  flex: { flex: 1, gap: 4 },
  name: { ...Typography.h2, color: Colors.text },
  meta: { ...Typography.body, color: Colors.textSecondary },
  stats: { ...Typography.bodyMedium, color: Colors.primaryText, fontWeight: '600' },
});
