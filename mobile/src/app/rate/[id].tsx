import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { FriendAction } from '@/features/friends/FriendAction';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, EmptyState, ErrorText, Page, Stars } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Colors, Typography } from '@/theme';

/** «Как прошла игра?» (Figma, кадр 22; UC-07): оценка 1–5, одна на пару, себя оценить нельзя (FR-26). */
export default function RateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gameId = Number(id);
  const { t, errorText } = useI18n();
  const { data, loading, error: loadError, setData } = useLoad(() => Api.ratingCandidates(gameId), [gameId]);
  const [error, setError] = useState<string | null>(null);
  const closed = data ? new Date(data.windowEndsAt).getTime() < Date.now() : false;

  const rate = async (ratedId: number, score: number) => {
    setError(null);
    try {
      setData(await Api.rate(gameId, ratedId, score));
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Page title={t.rate.title} loading={loading && !data}>
      {loadError ? <Banner tone="danger" text={loadError} /> : null}
      <Banner tone={closed ? 'danger' : 'info'} text={closed ? t.rate.closed : t.rate.window} />
      {data?.players.length === 0 ? <EmptyState title={t.common.noData} description={t.rate.empty} /> : null}
      {data?.players.map((p) => (
        <Card key={p.id}>
          <CardTitle>{p.name}</CardTitle>
          <CardText>{t.rate.together}</CardText>
          <Stars value={p.myScore ?? 0} onChange={p.myScore || closed ? undefined : (s) => void rate(p.id, s)} />
          <Text style={styles.caption}>{p.myScore ? `${t.rate.labels[p.myScore]} · ${t.rate.your(p.myScore)}` : t.rate.none}</Text>
          {data.gameStatus === 'COMPLETED' ? <FriendAction userId={p.id} /> : null}
        </Card>
      ))}
      <ErrorText text={error} />
    </Page>
  );
}

const styles = StyleSheet.create({ caption: { ...Typography.label, fontWeight: '600', color: Colors.primaryText } });
