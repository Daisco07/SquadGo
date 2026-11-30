import { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Card, CardText, CardTitle, ErrorText, goBack, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui';

/** «Подтверждение действия» (Figma, кадр 20): отмена игры (Д-03), исключение участника (Д-02) или удаление площадки. */
export default function ConfirmScreen() {
  const { action, id, userId, name } = useLocalSearchParams<{ action: 'cancel' | 'kick' | 'deleteVenue'; id: string; userId?: string; name?: string }>();
  const { t, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = (name ?? '').split(' ')[0];

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      if (action === 'deleteVenue') {
        await Api.deleteVenue(Number(id));
        // Возврат в «Мои площадки» без экрана расписания удалённой площадки в истории.
        router.dismissTo('/(landlord)/venues' as Href);
      } else if (action === 'cancel') {
        await Api.cancelGame(Number(id));
        router.replace(`/game/${id}` as Href);
      } else {
        await Api.kick(Number(id), Number(userId));
        goBack(`/manage/${id}` as Href);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={t.manage.confirmTitle}>
      {action === 'deleteVenue' ? (
        <Card>
          <CardTitle>{t.landlord.deleteQuestion(name ?? '')}</CardTitle>
          <CardText>{t.landlord.deleteText}</CardText>
          <Button title={t.landlord.deleteYes} variant="dangerSoft" disabled={busy} onPress={() => void run()} />
          <Button title={t.landlord.keepVenue} variant="soft" onPress={() => goBack()} />
        </Card>
      ) : action === 'cancel' ? (
        <Card>
          <CardTitle>{t.manage.cancelQuestion}</CardTitle>
          <CardText>{t.manage.cancelText}</CardText>
          <Button title={t.manage.cancelYes} variant="dangerSoft" disabled={busy} onPress={() => void run()} />
          <Button title={t.manage.keepGame} variant="soft" onPress={() => goBack()} />
        </Card>
      ) : (
        <Card>
          <CardTitle>{t.manage.kickQuestion(short)}</CardTitle>
          <CardText>{t.manage.kickText}</CardText>
          <Button title={t.manage.kickYes(short)} variant="dangerSoft" disabled={busy} onPress={() => void run()} />
          <Button title={t.manage.keepPlayer} variant="soft" onPress={() => goBack()} />
        </Card>
      )}
      <ErrorText text={error} />
    </Page>
  );
}
