import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import {
  Avatar,
  Banner,
  Card,
  CardText,
  CardTitle,
  Page,
} from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';
import { Colors, Spacing, Typography } from '@/theme';

export default function InviteFriendsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gameId = Number(id);
  const { t, errorText } = useI18n();

  const { data, loading, error, reload } = useLoad(async () => {
    const [friendLists, game, participants] = await Promise.all([
      Api.friends(),
      Api.game(gameId),
      Api.participants(gameId),
    ]);
    return { friendLists, game, participants };
  }, [gameId]);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [sent, setSent] = useState<Record<number, boolean>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const invite = async (userId: number) => {
    setBusyId(userId);
    setFeedback(null);
    setActionError(null);

    try {
      const result = await Api.friendInvite(gameId, userId);
      setSent((previous) => ({
        ...previous,
        [userId]: true,
      }));
      setFeedback(
        result.status === 'ALREADY_INVITED'
          ? t.friends.inviteAlready
          : t.friends.inviteSent,
      );
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  if (!data) {
    return (
      <Page title={t.friends.invite} loading={loading}>
        {error ? <Banner tone="danger" text={error} /> : null}
      </Page>
    );
  }

  const { game, friendLists, participants } = data;

  const canInvite =
    game.status === 'OPEN' &&
    game.seatsFree > 0 &&
    new Date(game.startTime).getTime() > Date.now() &&
    (
      game.myBooking?.status === 'HELD' ||
      game.myBooking?.status === 'PAID'
    );

  const participantIds = new Set(participants.map((p) => p.id));

  const candidates = friendLists.friends.filter(
    (friend) => !participantIds.has(friend.user.id),
  );

  return (
    <Page
      title={t.friends.invite}
      subtitle={t.friends.inviteSubtitle}
      onRefresh={() => void reload()}
    >
      {error ? <Banner tone="danger" text={error} /> : null}
      {feedback ? <Banner tone="success" text={feedback} /> : null}
      {actionError ? <Banner tone="danger" text={actionError} /> : null}

      <Banner text={t.friends.inviteHint} />

      {!canInvite ? (
        <Banner tone="warning" text={t.friends.inviteClosed} />
      ) : null}

      {candidates.length === 0 ? (
        <Card>
          <CardText>{t.friends.inviteEmpty}</CardText>
        </Card>
      ) : null}

      {candidates.map((friend) => (
        <Card key={friend.user.id}>
          <View style={styles.person}>
            <Avatar user={friend.user} size={44} />
            <View style={styles.info}>
              <CardTitle>{friend.user.name}</CardTitle>
              <Text style={styles.rating}>
                ★ {friend.user.rating ?? '—'}
              </Text>
            </View>
          </View>

          <Button
            title={
              sent[friend.user.id]
                ? t.friends.inviteSent
                : t.friends.inviteAction
            }
            variant={sent[friend.user.id] ? 'muted' : 'soft'}
            disabled={
              !canInvite ||
              busyId !== null ||
              Boolean(sent[friend.user.id])
            }
            onPress={() => void invite(friend.user.id)}
          />
        </Card>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  info: { flex: 1, gap: Spacing.xs },
  rating: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
});