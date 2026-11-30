import { useState } from 'react';
import { Alert, Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { gameTitle, useGameStatus } from '@/features/games/gameText';
import { Api } from '@/shared/api/endpoints';
import type { Game } from '@/shared/api/types';
import { Banner, Card, CardText, CardTitle, ErrorText, Page, Segmented, StatusLabel } from '@/shared/components';
import { formatDateTime, formatPrice } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/** Игры в админ-панели: отмена игры администратором с Void или Refund (FR-28, FR-16). */
export default function AdminGamesScreen() {
  const { t, errorText } = useI18n();
  const [status, setStatus] = useState<'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED'>('OPEN');
  const { data, error, loading, reload } = useLoad(() => Api.adminGames(status), [status]);
  const [actionError, setActionError] = useState<string | null>(null);

  const cancel = (g: Game) => {
    const run = async () => {
      try {
        await Api.adminCancelGame(g.id);
        await reload();
      } catch (e) {
        setActionError(errorText(e));
      }
    };
    if (Platform.OS === 'web') { if (window.confirm(t.manage.cancelQuestion)) void run(); }
    else Alert.alert(t.manage.cancelQuestion, undefined, [{ text: t.common.no, style: 'cancel' }, { text: t.common.yes, style: 'destructive', onPress: () => void run() }]);
  };

  return (
    <Page title={t.admin.gamesTitle} hideBack loading={loading && !data} onRefresh={() => void reload()}>
      <Segmented options={[{ value: 'OPEN', label: t.game.statusOpen }, { value: 'FULL', label: t.game.statusFull }, { value: 'COMPLETED', label: t.game.statusCompleted }, { value: 'CANCELLED', label: t.game.statusCancelled }]} value={status} onChange={setStatus} />
      {error ? <Banner tone="danger" text={error} /> : null}
      <ErrorText text={actionError} />
      {data?.map((g) => <AdminGame key={g.id} game={g} onCancel={() => cancel(g)} />)}
    </Page>
  );
}

function AdminGame({ game, onCancel }: { game: Game; onCancel: () => void }) {
  const { t, lang, name } = useI18n();
  const status = useGameStatus(game);
  return (
    <Card>
      <StatusLabel text={`#${game.id} · ${status} · ${game.seatsTaken}/${game.seatsTotal}`} />
      <CardTitle>{gameTitle(game, name)}</CardTitle>
      <CardText>{formatDateTime(game.startTime, lang)} · {formatPrice(game.pricePerSeat)} · {game.organizer.name}</CardText>
      <Button title={t.admin.journalTitle} variant="soft" onPress={() => router.push(`/(admin)/journal?gameId=${game.id}` as Href)} />
      {game.status === 'OPEN' || game.status === 'FULL' ? <Button title={t.admin.cancelGame} variant="dangerSoft" onPress={onCancel} /> : null}
    </Card>
  );
}
