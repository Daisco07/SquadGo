import { useState } from 'react';
import { router, type Href } from 'expo-router';
import { gameTitle, useGameStatus } from '@/features/games/gameText';
import { Api } from '@/shared/api/endpoints';
import type { Game } from '@/shared/api/types';
import { Banner, Card, CardText, CardTitle, EmptyState, Page, Segmented, StatusLabel } from '@/shared/components';
import { formatDay, formatPrice, formatTime } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/** «Мои игры» (Figma, кадр 15): предстоящие и история участия. */
export default function MyGamesScreen() {
  const { t } = useI18n();
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  const { data, error, loading, reload } = useLoad(() => Api.myGames());
  const now = Date.now();
  const list = (data ?? []).filter((g) => {
    const upcoming = (g.status === 'OPEN' || g.status === 'FULL') && new Date(g.endTime).getTime() > now;
    return tab === 'upcoming' ? upcoming : !upcoming;
  });
  if (tab === 'upcoming') list.sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <Page title={t.myGames.title} subtitle={t.myGames.subtitle} hideBack loading={loading && !data} onRefresh={() => void reload()}>
      <Button title={t.feed.createGame} onPress={() => router.push('/create-game' as Href)} />
      <Segmented options={[{ value: 'upcoming', label: t.myGames.upcoming }, { value: 'history', label: t.myGames.history }]} value={tab} onChange={setTab} />
      {error ? <Banner tone="danger" text={error} /> : null}
      {!list.length && !error ? <EmptyState title={t.common.noData} description={t.myGames.empty} /> : null}
      {list.map((g) => <MyGameCard key={g.id} game={g} />)}
    </Page>
  );
}

function MyGameCard({ game }: { game: Game }) {
  const { t, lang, name } = useI18n();
  const status = useGameStatus(game);
  const b = game.myBooking;
  const money = b?.status === 'PAID' ? t.myGames.paid(formatPrice(game.pricePerSeat)) : b?.status === 'HELD' ? t.myGames.held(formatPrice(game.pricePerSeat)) : null;
  return (
    <Card>
      <StatusLabel text={`${status} · ${game.seatsTaken} / ${game.seatsTotal}${game.isOrganizer ? ` · ${t.game.organizer.toLowerCase()}` : ''}`} tone={game.status === 'CANCELLED' ? 'danger' : game.status === 'FULL' ? 'success' : 'info'} />
      <CardTitle>{gameTitle(game, name)}</CardTitle>
      <CardText>{formatDay(game.startTime, lang)} · {formatTime(game.startTime)}</CardText>
      {money ? <CardText>{money}</CardText> : null}
      <Button title={t.myGames.open} variant="soft" onPress={() => router.push(`/game/${game.id}` as Href)} />
    </Card>
  );
}
