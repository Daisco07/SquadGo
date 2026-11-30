import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, ErrorText, goBack, Page } from '@/shared/components';
import { formatPrice } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui';

/** «Отменить занятые часы?» (Figma, кадр 31; Д-05, FR-22): игра отменяется, участникам — полный возврат (FR-16). */
export default function CancelSlotScreen() {
  const { slotId, seats, price, range } = useLocalSearchParams<{ slotId: string; gameId: string; seats: string; price: string; range: string }>();
  const { t, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const each = Number(price);
  const players = Number(seats);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await Api.withdrawSlot(Number(slotId));
      goBack();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title={t.landlord.cancelTitle}
      footer={
        <>
          <Button title={t.landlord.cancelConfirm} variant="dangerSoft" disabled={busy} onPress={() => void confirm()} />
          <Button title={t.landlord.keep} variant="soft" onPress={() => goBack()} />
        </>
      }
    >
      <Card><CardTitle>{range}</CardTitle><CardText>{t.game.team(players, players)}</CardText></Card>
      <Banner tone="danger" text={t.landlord.cancelBanner(formatPrice(each), formatPrice(each * players))} />
      <CardText>{t.landlord.cancelNote}</CardText>
      <ErrorText text={error} />
    </Page>
  );
}
