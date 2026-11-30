import { router, useLocalSearchParams, type Href } from 'expo-router';
import { gameTitle, useGameStatus } from '@/features/games/gameText';
import { Api } from '@/shared/api/endpoints';
import type { Game } from '@/shared/api/types';
import { Banner, Card, CardText, CardTitle, Page, StatusLabel } from '@/shared/components';
import { formatDay, formatRange } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/** «Управление игрой» (Figma, кадр 19): участники, исключение (FR-20), отмена игры (FR-19). */
export default function ManageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gameId = Number(id);
  const { t, name } = useI18n();
  const { data, error, loading, reload } = useLoad(async () => {
    const [game, participants] = await Promise.all([Api.game(gameId), Api.participants(gameId)]);
    return { game, participants };
  }, [gameId]);

  if (!data) return <Page title={t.manage.title} loading={loading}>{error ? <Banner tone="danger" text={error} /> : null}</Page>;
  const { game, participants } = data;
  const open = game.status === 'OPEN';

  return (
    <Page
      title={t.manage.title}
      subtitle={t.manage.subtitle(gameTitle(game, name))}
      onRefresh={() => void reload()}
      footer={
        <>
          <Button title={t.game.openChat} onPress={() => router.push(`/chat/${gameId}` as Href)} />
          {open ? <Button title={t.manage.cancelGame} variant="dangerSoft" onPress={() => router.push(`/confirm?action=cancel&id=${gameId}` as Href)} /> : null}
        </>
      }
    >
      <Summary game={game} />
      {participants.map((p) => (
        <Card key={p.id}>
          <CardTitle>{p.name}</CardTitle>
          <CardText>{p.isOrganizer ? t.manage.you : p.bookingStatus === 'PAID' ? t.manage.paid : t.manage.held}</CardText>
          {open && !p.isOrganizer ? (
            <Button title={t.manage.kick} variant="dangerSoft" onPress={() => router.push(`/confirm?action=kick&id=${gameId}&userId=${p.id}&name=${encodeURIComponent(p.name)}` as Href)} />
          ) : null}
        </Card>
      ))}
    </Page>
  );
}

function Summary({ game }: { game: Game }) {
  const { t, lang } = useI18n();
  const status = useGameStatus(game);
  return (
    <Card>
      <StatusLabel text={`${game.seatsTaken} / ${game.seatsTotal}`} />
      <CardTitle>{status}</CardTitle>
      <CardText>{formatDay(game.startTime, lang)} · {formatRange(game.startTime, game.endTime)}</CardText>
      <CardText>{t.manage.minFree(game.minPlayers, game.seatsFree)}</CardText>
    </Card>
  );
}
