import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { gameTitle } from '@/features/games/gameText';
import { Api } from '@/shared/api/endpoints';
import type { Game, Operation } from '@/shared/api/types';
import { Banner, Card, CardText, CardTitle, ErrorText, KeyValue, Page, StatusLabel } from '@/shared/components';
import { districtLabel, formatDay, formatPrice, formatRange, formatTime } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';
import { Colors, Spacing, Typography } from '@/theme';

type Kind = 'failed' | 'success' | 'confirmed' | 'refund' | 'voided' | 'own' | 'excluded' | 'holdInvalid';

/** Какой экран результата показать по реальному состоянию брони и игры. */
function kindOf(game: Game, operations: Operation[], param?: string): Kind {
  if (param === 'failed') return 'failed';
  const b = game.myBooking;
  if (!b) return 'failed';
  if (b.status === 'HELD') return 'success';
  if (b.status === 'PAID') return 'confirmed';
  if (b.status === 'REFUNDED') return 'refund';
  if (b.cancelReason === 'game_cancelled' || game.status === 'CANCELLED') return 'voided';
  if (b.cancelReason === 'excluded') return 'excluded';
  // hold_invalid: либо заморозка не прошла сразу (UC-11), либо стала недействительной перед списанием (FR-15).
  if (b.cancelReason === 'hold_invalid') return operations.some((op) => op.type === 'HOLD' && op.status === 'SUCCESS') ? 'holdInvalid' : 'failed';
  return 'own';
}

/**
 * Экраны результата брони (Figma, кадры 11–14, 35, 37):
 * не забронировано, «Ты в команде!», «Игра состоится», отмена игры с возвратом, своя отмена, сбой списания.
 */
export default function ResultScreen() {
  const { id, kind: param } = useLocalSearchParams<{ id: string; kind?: string }>();
  const gameId = Number(id);
  const { t, lang, name, errorText } = useI18n();
  const [cancelError, setCancelError] = useState<string | null>(null);
  const { data, loading, reload } = useLoad(async () => {
    const [game, operations] = await Promise.all([Api.game(gameId), Api.operations(gameId).catch(() => [] as Operation[])]);
    return { game, operations };
  }, [gameId]);

  if (!data) return <Page title="" loading={loading} />;
  const { game, operations } = data;
  const kind = kindOf(game, operations, param);
  const price = formatPrice(game.pricePerSeat);
  const title = gameTitle(game, name);
  const when = `${formatDay(game.startTime, lang)} · ${formatRange(game.startTime, game.endTime)}`;
  // Кадр 12: отмена брони прямо с экрана «Ты в команде!» — до набора состава, без комиссии (FR-13).
  const cancelOwn = () => {
    const run = () => void Api.cancelBooking(gameId).then(() => reload()).catch((e: unknown) => setCancelError(errorText(e)));
    if (Platform.OS === 'web') {
      if (window.confirm(t.game.cancelBookingConfirm)) run();
    } else Alert.alert(t.game.cancelBookingConfirm, undefined, [{ text: t.common.no, style: 'cancel' }, { text: t.game.cancelBooking, style: 'destructive', onPress: run }]);
  };
  const toGame = <Button key="g" title={t.booking.backToGame} variant="soft" onPress={() => router.replace(`/game/${gameId}` as Href)} />;
  const toFeed = <Button key="f" title={t.booking.findOther} onPress={() => router.replace('/(player)/feed' as Href)} />;
  const chat = <Button key="c" title={t.game.openChat} onPress={() => router.push(`/chat/${gameId}` as Href)} />;
  const history = operations.length ? (
    <Card>
      <CardTitle>{t.booking.history}</CardTitle>
      {operations.map((op, i) => (
        <KeyValue key={i} label={formatTime(op.createdAt)} value={`${t.booking.op[op.type] ?? op.type} ${formatPrice(op.amount)}${op.status === 'ERROR' ? ' ✕' : ''}`} />
      ))}
    </Card>
  ) : null;

  switch (kind) {
    case 'failed':
      return (
        <Page title={t.booking.failedTitle} subtitle={t.booking.failedSubtitle} footer={<><Button title={t.booking.otherCard} onPress={() => router.push('/cards' as Href)} />{toGame}</>}>
          <Banner tone="danger" text={t.errors.INSUFFICIENT_FUNDS} />
          <Card><CardTitle>{t.booking.failedCard(price)}</CardTitle><CardText>{title}</CardText></Card>
          <Text style={styles.note}>{t.booking.failedNote}</Text>
        </Page>
      );
    case 'success': {
      const left = Math.max(0, game.minPlayers - game.seatsTaken);
      return (
        <Page title={t.booking.successTitle} subtitle={t.booking.successSubtitle(`SG-${String(game.myBooking?.id ?? 0).padStart(4, '0')}`, formatDay(game.startTime, lang))} fallback={'/(player)/my-games' as Href}
          footer={<>{chat}<Button title={t.game.booked} variant="muted" disabled /><Button title={t.game.cancelBooking} variant="dangerSoft" onPress={cancelOwn} /></>}>
          <Banner tone="warning" text={t.booking.successBanner(price)} />
          <Card>
            <StatusLabel text={`${t.game.statusOpen} · ${game.seatsTaken} / ${game.seatsTotal}`} />
            <CardTitle>{title}</CardTitle>
            <CardText>{when}</CardText>
          </Card>
          <View style={styles.next}>
            <Text style={styles.nextTitle}>{t.booking.next}</Text>
            <Text style={styles.step}>1. {t.booking.next1(left || game.seatsFree)}</Text>
            <Text style={styles.step}>2. {t.booking.next2(price)}</Text>
            <Text style={styles.step}>3. {t.booking.next3}</Text>
          </View>
          <ErrorText text={cancelError} />
        </Page>
      );
    }
    case 'confirmed':
      return (
        <Page title={t.booking.confirmedTitle} subtitle={title} footer={<>{game.status !== 'COMPLETED' ? chat : null}<Button title={t.booking.noCancel} variant="muted" disabled /><Text style={styles.note}>{t.booking.noCancelNote}</Text></>}>
          <Banner text={t.booking.confirmedBanner(game.seatsTotal)} />
          <Card><CardTitle>{t.booking.paid(price)}</CardTitle><CardText>{t.booking.captured}</CardText><CardText strong>{when}</CardText></Card>
          <Card><CardTitle>{t.booking.meet}</CardTitle><CardText>{game.venue.name}</CardText><CardText>{game.venue.address} · {districtLabel(game.venue.district, name)}</CardText></Card>
          {history}
        </Page>
      );
    case 'refund':
    case 'voided':
      return (
        <Page title={t.booking.gameCancelledTitle} subtitle={`${title} · ${formatDay(game.startTime, lang)}`} footer={toFeed}>
          <Banner tone="danger" text={t.booking.reason[game.cancelReason ?? ''] ?? t.game.statusCancelled} />
          <Card>
            <StatusLabel text={kind === 'refund' ? t.booking.refunded(price) : t.booking.released(price)} />
            <CardText>{kind === 'refund' ? t.booking.refundNote : t.booking.voidNote}</CardText>
          </Card>
          {history}
        </Page>
      );
    case 'excluded':
      return (
        <Page title={t.booking.excludedTitle} subtitle={title} footer={toFeed}>
          <Banner tone="danger" text={t.booking.excludedNote} />
          {history}
        </Page>
      );
    case 'holdInvalid':
      return (
        <Page title={t.booking.holdInvalidTitle} subtitle={`${title} · ${t.game.statusOpen.toLowerCase()}`} footer={<><Button title={t.booking.updateCard} onPress={() => router.push('/cards' as Href)} />{toGame}</>}>
          <Banner tone="danger" text={t.booking.holdInvalidBanner} />
          <Text style={styles.note}>{t.booking.holdInvalidNote}</Text>
          <Card><CardTitle>{t.game.team(game.seatsTaken, game.seatsTotal)}</CardTitle><CardText>{t.game.free(game.seatsFree)}</CardText></Card>
          {history}
        </Page>
      );
    default:
      return (
        <Page title={t.booking.cancelledTitle} subtitle={`${title} · ${formatDay(game.startTime, lang)}`} footer={toFeed}>
          <Card tone="info"><CardTitle>{t.booking.released(price)}</CardTitle><CardText>{t.booking.releasedNote}</CardText></Card>
          <Card><CardTitle>{t.booking.seatFree}</CardTitle><CardText>{t.booking.seatFreeNote}</CardText></Card>
          {history}
        </Page>
      );
  }
}

const styles = StyleSheet.create({
  note: { ...Typography.caption, color: Colors.textSecondary },
  next: { gap: Spacing.xs },
  nextTitle: { ...Typography.h2, color: Colors.text, marginBottom: Spacing.xs },
  step: { ...Typography.body, color: Colors.text },
});
