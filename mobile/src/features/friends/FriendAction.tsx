import { useState } from 'react';
import { View } from 'react-native';
import { Api } from '@/shared/api/endpoints';
import { ErrorText } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useLoad } from '@/shared/useLoad';
import { Button } from '@/shared/ui';

export function FriendAction({ userId }: { userId: number }) {
  const { t, errorText } = useI18n();
  const { data, error, loading, reload } = useLoad(
    () => Api.friendStatus(userId),
    [userId],
  );
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const act = async (operation: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await operation();
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return null;

  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      {data?.status === 'NONE' ? (
        <Button
          title={t.friends.add}
          variant="soft"
          disabled={busy}
          onPress={() => void act(() => Api.friendRequest(userId))}
        />
      ) : null}
      {data?.status === 'PENDING_IN' ? (
        <Button
          title={t.friends.accept}
          variant="soft"
          disabled={busy}
          onPress={() => void act(() => Api.friendAccept(userId))}
        />
      ) : null}
      {data?.status === 'PENDING_OUT' ? (
        <Button title={t.friends.requested} variant="muted" disabled />
      ) : null}
      {data?.status === 'ACCEPTED' ? (
        <Button title={t.friends.connected} variant="muted" disabled />
      ) : null}
      <ErrorText text={actionError ?? error} />
    </View>
  );
}