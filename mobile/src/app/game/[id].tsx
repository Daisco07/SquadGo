import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { FriendAction } from '@/features/friends/FriendAction';
import { GameProgress } from '@/features/games/GameProgress';
import { gameTitle, hasActiveBooking, statusTone, useGameStatus } from '@/features/games/gameText';
import { Api } from '@/shared/api/endpoints';
import type { Game, Participant } from '@/shared/api/types';
import { Avatar, Banner, Card, CardText, CardTitle, EmptyState, Page, StatusLabel } from '@/shared/components';
import { cityOf, districtLabel, formatDay, formatPrice, formatRange } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { useSession } from '@/shared/session';
import { Button } from '@/shared/ui';
import { Colors, Spacing, Typography } from '@/theme';

function confirm(text: string, onYes: () => void, yes: string, no: string) {
  if (Platform.OS === 'web') {
    if (window.confirm(text)) onYes();
    return;
  }
  Alert.alert(text, undefined, [{ text: no, style: 'cancel' }, { text: yes, style: 'destructive', onPress: onYes }]);
}

/** Карточка игры (Figma, кадр 8): состав, организатор, участники и действия по статусу. */
export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gameId = Number(id);
  const { t, lang, name, errorText } = useI18n();
  const { user } = useSession();
  const { data, error, loading, reload } = useLoad(async () => {
    const [game, participants] = await Promise.all([Api.game(gameId), Api.participants(gameId)]);
    return { game, participants };
  }, [gameId]);
  const [busy, setBusy] = useState(false);

  if (!data) return <Page title={t.game.notFound} loading={loading}>{error ? <EmptyState title={t.common.error} description={error} /> : null}</Page>;
  const { game, participants } = data;

  const cancelBooking = () =>
    confirm(t.game.cancelBookingConfirm, () => void (async () => {
      setBusy(true);
      try {
        await Api.cancelBooking(gameId);
        router.replace(`/result/${gameId}` as Href);
      } catch (e) {
        Alert.alert(t.common.error, errorText(e));
      } finally {
        setBusy(false);
      }
    })(), t.game.cancelBooking, t.common.no);

  return (
    <Page title={gameTitle(game, name)} subtitle={`${formatDay(game.startTime, lang)} · ${formatRange(game.startTime, game.endTime)} · ${name(cityOf(game.venue.district))}, UTC+5`} onRefresh={() => void reload()}>
      <StatusCard game={game} />
      <Card>
        <CardTitle>{t.game.organizer} · {game.organizer.name}</CardTitle>
        <CardText>{game.organizer.rating !== null ? `★ ${game.organizer.rating}` : t.game.noRating}</CardText>
      </Card>
      <Participants
        list={participants}
        canFriend={game.status === 'COMPLETED' && game.myBooking?.status === 'PAID'}
        selfId={user?.id}
      />
      {game.status === 'OPEN' && !hasActiveBooking(game) && !game.isOrganizer ? <Banner text={t.game.holdHint(formatPrice(game.pricePerSeat))} /> : null}
      {game.isExcluded ? <Banner tone="danger" text={t.game.excluded} /> : null}
      <Actions game={game} busy={busy} onCancelBooking={cancelBooking} />
    </Page>
  );
}

function StatusCard({ game }: { game: Game }) {
  const { t, name } = useI18n();
  const status = useGameStatus(game);
  const tone = statusTone(game);
  return (
    <Card>
      <StatusLabel text={`${status} · ${t.game.minPlayers(game.minPlayers)}`} tone={tone === 'danger' ? 'danger' : tone === 'warning' ? 'warning' : tone === 'success' ? 'success' : 'info'} />
      <CardTitle>{name(game.sport)} · {t.game.seats(game.seatsTotal)}</CardTitle>
      <CardText>{game.venue.name}</CardText>
      <CardText>{game.venue.address} · {districtLabel(game.venue.district, name)}</CardText>
      <GameProgress taken={game.seatsTaken} total={game.seatsTotal} tone={tone} />
      <Text style={styles.price}>{formatPrice(game.pricePerSeat)} <Text style={styles.per}>{t.game.perPlayer}</Text></Text>
    </Card>
  );
}

function Participants({ list, canFriend, selfId }: { list: Participant[]; canFriend: boolean; selfId?: number }) {
  const { t, name: _n } = useI18n();
  void _n;
  if (!list.length) return null;
  return (
    <Card>
      <CardTitle>{t.game.participants} · {list.length}</CardTitle>
      {list.map((p) => (
        <View key={p.id} style={styles.person}>
          <Avatar user={p} size={36} />
          <View style={styles.flex}>
            <Text style={styles.personName}>{p.name}{p.isOrganizer ? ` · ${t.game.organizer.toLowerCase()}` : ''}</Text>
            <Text style={styles.personMeta}>{p.rating !== null ? `★ ${p.rating}` : t.game.noRating}</Text>
            {canFriend && selfId !== undefined && p.id !== selfId && p.bookingStatus === 'PAID' ? <FriendAction userId={p.id} /> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

function Actions({ game, busy, onCancelBooking }: { game: Game; busy: boolean; onCancelBooking: () => void }) {
  const { t } = useI18n();
  const go = (href: string) => router.push(href as Href);
  const booked = hasActiveBooking(game);
  const items: React.ReactNode[] = [];

  if (game.isOrganizer) {
    if (game.status === 'OPEN' || game.status === 'FULL') items.push(<Button key="m" title={t.game.manage} onPress={() => go(`/manage/${game.id}`)} />);
    if (game.status === 'COMPLETED') items.push(<Button key="a" title={t.game.attendance} onPress={() => go(`/attendance/${game.id}`)} />);
  } else if (game.status === 'OPEN' && !booked) {
    items.push(<Button key="b" title={game.seatsFree > 0 ? t.game.takeSeat : t.game.full} disabled={game.seatsFree === 0 || game.isExcluded} variant={game.seatsFree > 0 && !game.isExcluded ? 'primary' : 'muted'} onPress={() => go(`/book/${game.id}`)} />);
  } else if (booked && game.status === 'OPEN') {
    items.push(<Button key="d" title={t.game.booked} variant="muted" disabled />);
  }

  if (game.status === 'OPEN' && booked) {
    items.push(
      <Button
        key="invite-friends"
        title={t.friends.invite}
        variant="soft"
        onPress={() => go(`/invite-friends/${game.id}`)}
      />,
    );
  }

  if (game.canChat && game.status !== 'CANCELLED') items.push(<Button key="c" title={t.game.openChat} variant="soft" onPress={() => go(`/chat/${game.id}`)} />);
  if (game.status === 'COMPLETED' && game.myBooking?.status === 'PAID') items.push(<Button key="r" title={t.game.rate} variant="soft" onPress={() => go(`/rate/${game.id}`)} />);
  if (game.myBooking) items.push(<Button key="w" title={t.game.whatHappened} variant="soft" onPress={() => go(`/result/${game.id}`)} />);
  if (booked && game.status === 'OPEN' && !game.isOrganizer) items.push(<Button key="x" title={t.game.cancelBooking} variant="dangerSoft" disabled={busy} onPress={onCancelBooking} />);
  items.push(<Button key="rep" title={t.game.report} variant="soft" onPress={() => go(`/report?gameId=${game.id}`)} />);

  return <View style={styles.actions}>{items}</View>;
}

const styles = StyleSheet.create({
  price: { ...Typography.h2, color: Colors.text },
  per: { ...Typography.label, color: Colors.textSecondary },
  person: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  personName: { ...Typography.bodyMedium, color: Colors.text },
  personMeta: { ...Typography.label, color: Colors.textSecondary },
  actions: { gap: Spacing.md },
});
