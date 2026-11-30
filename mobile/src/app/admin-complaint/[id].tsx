import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { gameTitle } from '@/features/games/gameText';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, ErrorText, Page, StatusLabel } from '@/shared/components';
import { formatDateTime, formatTime } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

/** «Рассмотреть жалобу» (Figma, кадр 34; Д-08): блокировка, скрытие сообщения, отмена игры или отклонение. */
export default function ComplaintReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, name, errorText } = useI18n();
  const { data: c, loading, setData } = useLoad(() => Api.adminComplaint(Number(id)), [id]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (action: 'block' | 'hide_message' | 'cancel_game' | 'dismiss') => {
    setBusy(true);
    setError(null);
    try {
      setData(await Api.adminResolve(Number(id), action));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!c) return <Page title={t.admin.review} loading={loading} />;
  const open = c.status === 'NEW';

  return (
    <Page
      title={t.admin.review}
      subtitle={`SG-R${String(c.id).padStart(3, '0')} · ${formatDateTime(c.createdAt, lang)}`}
      footer={
        open ? (
          <>
            <Banner tone="danger" text={t.admin.blockNote} />
            <Button title={t.admin.block} variant="dangerSoft" disabled={busy} onPress={() => void act('block')} />
            {c.targetMessage ? <Button title={t.admin.hide} variant="soft" disabled={busy} onPress={() => void act('hide_message')} /> : null}
            {c.targetGame || c.targetMessage ? <Button title={t.admin.cancelGame} variant="soft" disabled={busy} onPress={() => void act('cancel_game')} /> : null}
            <Button title={t.admin.dismiss} variant="soft" disabled={busy} onPress={() => void act('dismiss')} />
          </>
        ) : (
          <Banner tone="success" text={t.admin.resolvedBy(c.resolvedBy?.name ?? '—')} />
        )
      }
    >
      <Card>
        <StatusLabel text={c.status === 'NEW' ? t.admin.statusNew : t.admin.statusResolved} tone={open ? 'warning' : 'success'} />
        <CardTitle>{c.reason}</CardTitle>
        <CardText>{t.admin.author}: {c.author.name}</CardText>
      </Card>
      <Card>
        <CardTitle>{t.admin.target}</CardTitle>
        {c.targetUser ? <CardText>{c.targetUser.name}{c.targetUser.isBlocked ? ` · ${t.admin.blocked}` : ''}</CardText> : null}
        {c.targetMessage ? <CardText>{c.targetMessage.author.name}: «{c.targetMessage.text}»{c.targetMessage.isHidden ? ' · hidden' : ''}</CardText> : null}
        {c.targetGame ? <CardText>{gameTitle(c.targetGame, name)} · {c.targetGame.status}</CardText> : null}
      </Card>
      {c.context?.length ? (
        <Card>
          <CardTitle>{t.admin.context}</CardTitle>
          {c.context.map((m) => <CardText key={m.id} strong={m.id === c.targetMessage?.id}>{formatTime(m.sentAt)} {m.author.name}: {m.text}</CardText>)}
        </Card>
      ) : null}
      <ErrorText text={error} />
    </Page>
  );
}
