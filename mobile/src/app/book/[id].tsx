import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { gameTitle } from '@/features/games/gameText';
import { ApiError } from '@/shared/api/client';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, ErrorText, Page, SectionLabel } from '@/shared/components';
import { formatDay, formatPrice, formatRange } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';

/** «Занять место» (Figma, кадр 9; UC-04, UC-10): проверка деталей и заморозка суммы. Hold — не списание. */
export default function BookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gameId = Number(id);
  const { t, lang, name, errorText } = useI18n();
  const { data, loading, error: loadError } = useLoad(async () => {
    const [game, cards] = await Promise.all([Api.game(gameId), Api.cards()]);
    return { game, card: cards.find((c) => c.primary) ?? null };
  }, [gameId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await Api.book(gameId);
      router.replace(`/result/${gameId}?kind=success` as Href);
    } catch (e) {
      // UC-11: при нехватке средств бронь не создаётся — экран «Место не забронировано».
      if (e instanceof ApiError && (e.code === 'INSUFFICIENT_FUNDS' || e.code === 'PAYMENT_DECLINED')) router.replace(`/result/${gameId}?kind=failed&code=${e.code}` as Href);
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const game = data?.game;
  return (
    <Page
      title={t.booking.title}
      subtitle={t.booking.subtitle}
      loading={loading && !data}
      footer={
        game ? (
          <Button title={busy ? t.booking.holding : t.booking.hold(formatPrice(game.pricePerSeat))} disabled={busy || !data?.card || game.status !== 'OPEN' || game.seatsFree === 0} onPress={() => void submit()} />
        ) : null
      }
    >
      {loadError ? <Banner tone="danger" text={loadError} /> : null}
      {game ? (
        <>
          <Card>
            <CardTitle>{gameTitle(game, name)}</CardTitle>
            <CardText>{formatDay(game.startTime, lang)} · {formatRange(game.startTime, game.endTime)}</CardText>
            <CardText>{game.venue.name}</CardText>
          </Card>
          <SectionLabel>{t.booking.payment}</SectionLabel>
          <Pressable onPress={() => router.push('/cards' as Href)} style={({ pressed }) => [styles.payRow, pressed && styles.pressed]}>
            <Text style={styles.payText}>{data?.card ? `•••• ${data.card.last4}` : t.booking.noCard}</Text>
            <Text style={styles.link}>{data?.card ? t.booking.change : t.booking.addCard}</Text>
          </Pressable>
          <Card>
            <CardTitle>{t.booking.toHold}</CardTitle>
            <CardText>{t.booking.perSeat}</CardText>
            <Text style={styles.amount}>{formatPrice(game.pricePerSeat)}</Text>
          </Card>
          <Banner text={t.booking.holdNote} />
          <Text style={styles.note}>{t.booking.cancelNote}</Text>
          <ErrorText text={error} />
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  payRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.lg, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md },
  payText: { ...Typography.bodyMedium, color: Colors.text },
  link: { ...Typography.bodyMedium, color: Colors.primaryText },
  pressed: { opacity: 0.7 },
  amount: { ...Typography.display, color: Colors.text, marginTop: Spacing.xs },
  note: { ...Typography.caption, color: Colors.textSecondary },
});
