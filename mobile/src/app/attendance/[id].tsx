import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { gameTitle } from '@/features/games/gameText';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardTitle, ErrorText, Page, Segmented } from '@/shared/components';
import { formatDay } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

type Mark = 'came' | 'missed';

/** «Отметить явку» (Figma, кадр 21; Д-04, FR-24): только профиль игрока, деньги не меняются. */
export default function AttendanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gameId = Number(id);
  const { t, lang, name, errorText } = useI18n();
  const { data, loading } = useLoad(async () => {
    const [game, participants] = await Promise.all([Api.game(gameId), Api.participants(gameId)]);
    return { game, players: participants.filter((p) => !p.isOrganizer && p.bookingStatus === 'PAID') };
  }, [gameId]);
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data) setMarks(Object.fromEntries(data.players.map((p) => [p.id, p.attended === false ? 'missed' : 'came'])));
  }, [data]);

  const save = async () => {
    setError(null);
    try {
      await Api.attendance(gameId, Object.entries(marks).map(([playerId, m]) => ({ playerId: Number(playerId), attended: m === 'came' })));
      setMsg(t.attendance.saved);
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (!data) return <Page title={t.attendance.title} loading={loading} />;
  return (
    <Page title={t.attendance.title} subtitle={`${gameTitle(data.game, name)} · ${formatDay(data.game.startTime, lang)}`} footer={<Button title={t.attendance.save} disabled={!data.players.length} onPress={() => void save()} />}>
      <Banner text={t.attendance.window(24)} />
      {data.players.map((p) => (
        <Card key={p.id}>
          <CardTitle>{p.name}</CardTitle>
          <Segmented<Mark> options={[{ value: 'came', label: t.attendance.came }, { value: 'missed', label: t.attendance.missed }]} value={marks[p.id] ?? 'came'} onChange={(v) => setMarks((m) => ({ ...m, [p.id]: v }))} />
        </Card>
      ))}
      {msg ? <Banner tone="success" text={msg} /> : null}
      <ErrorText text={error} />
    </Page>
  );
}
