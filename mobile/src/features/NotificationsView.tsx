import { Pressable } from 'react-native';
import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, EmptyState, Page, StatusLabel } from '@/shared/components';
import { formatDateTime } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';

/** Уведомления (Figma, кадр 24; FR-25). Тексты приходят на языке пользователя. */
export function NotificationsView({ hideBack }: { hideBack?: boolean }) {
  const { t, lang, name } = useI18n();
  const { data, error, loading, reload } = useLoad(() => Api.notifications(), [lang]);
  return (
    <Page title={t.notifications.title} subtitle={t.notifications.subtitle} hideBack={hideBack} loading={loading && !data} onRefresh={() => void reload()}>
      {error ? <Banner tone="danger" text={error} /> : null}
      {data?.length === 0 ? <EmptyState title={t.notifications.empty} description={t.notifications.subtitle} /> : null}
      {data?.map((n, i) => (
        <Pressable key={n.id} disabled={!n.game && !n.type.startsWith('friend_')}
          onPress={() => {
            if (
              n.type === 'friend_request_received' ||
              n.type === 'friend_request_accepted'
            ) {
              router.push('/friends' as Href);
            } else if (n.game) {
              router.push(`/game/${n.game.id}` as Href);
            }
          }}>
          <Card tone={i === 0 ? 'info' : 'default'}>
            <StatusLabel text={formatDateTime(n.sentAt, lang)} />
            <CardTitle>{n.title}</CardTitle>
            <CardText>{n.game ? `${name(n.game.sport)} · ${n.game.venue} — ${n.text}` : n.text}</CardText>
          </Card>
        </Pressable>
      ))}
    </Page>
  );
}
