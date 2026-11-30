import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, ErrorText, goBack, Page, SectionLabel, SelectField } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { Button, Chip, Input } from '@/shared/ui';
import { Spacing } from '@/theme';

/** «Отправить жалобу» (Figma, кадр 27; Д-07, FR-27): на пользователя, сообщение чата или игру. */
export default function ReportScreen() {
  const { gameId, messageId, userId } = useLocalSearchParams<{ gameId?: string; messageId?: string; userId?: string }>();
  const { t, errorText } = useI18n();
  const [reason, setReason] = useState(t.report.reasons[0]);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = messageId ? t.report.message : userId ? t.report.user : t.report.game;

  const submit = async () => {
    setError(null);
    try {
      const text = comment.trim() ? `${reason}: ${comment.trim()}` : reason;
      // Ровно один объект жалобы (CHECK в модели данных).
      await Api.complain(messageId ? { targetMessageId: Number(messageId), reason: text } : userId ? { targetUserId: Number(userId), reason: text } : { targetGameId: Number(gameId), reason: text });
      setSent(true);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Page
      title={t.report.title}
      subtitle={t.report.subtitle}
      footer={sent ? <Button title={t.common.done} onPress={() => goBack()} /> : <Button title={t.report.submit} onPress={() => void submit()} />}
    >
      <SelectField label={t.report.target} value={target} />
      <SectionLabel>{t.report.reason}</SectionLabel>
      <View style={styles.chips}>{t.report.reasons.map((r) => <Chip key={r} label={r} selected={r === reason} onPress={() => setReason(r)} />)}</View>
      <Input label={t.report.comment} placeholder={t.report.commentPlaceholder} multiline maxLength={900} value={comment} onChangeText={setComment} />
      <Banner text={sent ? t.report.sent : t.report.note} tone={sent ? 'success' : 'info'} />
      <ErrorText text={error} />
    </Page>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm } });
