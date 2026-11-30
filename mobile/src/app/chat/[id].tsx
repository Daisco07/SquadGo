import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { io, type Socket } from 'socket.io-client';
import { gameTitle } from '@/features/games/gameText';
import { API_URL, getAccessToken } from '@/shared/api/client';
import { Api } from '@/shared/api/endpoints';
import type { ChatMessage, Game } from '@/shared/api/types';
import { Banner, Card, EmptyState, ErrorText, Page } from '@/shared/components';
import { formatTime } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useSession } from '@/shared/session';
import { Button, Input } from '@/shared/ui';
import { Colors, Spacing, Typography } from '@/theme';

type Ack = { ok: true; history?: ChatMessage[]; message?: ChatMessage } | { ok: false; error: { code?: string; message?: string } };

/**
 * Чат игры (Figma, кадр 23; UC-05). WebSocket через Socket.IO (сервис чата, путь /chat);
 * доступ — только с бронью «Заморожен» или «Оплачен», права проверяются при каждой отправке (FR-09).
 */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gameId = Number(id);
  const { t, name } = useI18n();
  const { user } = useSession();
  const [game, setGame] = useState<Game | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [revoked, setRevoked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<Socket | null>(null);

  useEffect(() => {
    let alive = true;
    void Api.game(gameId).then((g) => alive && setGame(g)).catch(() => undefined);
    // История через REST — экран работает, даже если WebSocket недоступен.
    void Api.messages(gameId).then((m) => alive && setMessages(m)).catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)));

    void (async () => {
      const token = await getAccessToken();
      const origin = API_URL.replace(/\/api\/?$/, '');
      const s = io(origin, { path: '/chat', auth: { token }, transports: ['websocket'] });
      socket.current = s;
      s.on('connect', () => s.emit('join', { gameId }, (ack: Ack) => { if (ack.ok && ack.history) setMessages(ack.history); }));
      s.on('message', (m: ChatMessage) => setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m])));
      s.on('revoked', () => setRevoked(true));
    })();
    return () => {
      alive = false;
      socket.current?.disconnect();
    };
  }, [gameId]);

  const send = async () => {
    const value = text.trim();
    if (!value) return;
    setText('');
    setError(null);
    const s = socket.current;
    if (s?.connected) {
      s.emit('message', { gameId, text: value }, (ack: Ack) => {
        if (!ack.ok) {
          if (ack.error.code === 'CHAT_FORBIDDEN') setRevoked(true);
          setError(t.errors[ack.error.code ?? ''] ?? ack.error.message ?? t.common.error);
        } else if (ack.message) {
          const m = ack.message;
          setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
        }
      });
    } else {
      try {
        const m = await Api.sendMessage(gameId, value);
        setMessages((list) => [...list, m]);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }
  };

  return (
    <Page
      title={t.chat.title}
      subtitle={game ? `${gameTitle(game, name)} · ${t.chat.members(game.seatsTaken)}` : undefined}
      footer={
        revoked ? null : (
          <>
            <Input label={t.chat.message} placeholder={t.chat.placeholder} value={text} onChangeText={setText} maxLength={1000} />
            <Button title={t.chat.send} disabled={!text.trim()} onPress={() => void send()} />
          </>
        )
      }
    >
      <Banner tone={revoked ? 'danger' : 'info'} text={revoked ? t.chat.revoked : t.chat.access} />
      {messages.length === 0 ? <EmptyState title={t.common.noData} description={t.chat.empty} /> : null}
      {messages.map((m) => {
        const mine = m.author.id === user?.id;
        return (
          <Card key={m.id} tone={mine ? 'info' : 'default'}>
            <Text style={styles.author}>{mine ? t.chat.you : m.author.name}{m.author.isOrganizer ? ` · ${t.chat.organizer}` : ''}</Text>
            <Text style={styles.text}>{m.text}</Text>
            <View style={styles.meta}>
              <Text style={styles.time}>{formatTime(m.sentAt)}</Text>
              {mine ? null : (
                <Pressable hitSlop={8} onPress={() => router.push(`/report?messageId=${m.id}&gameId=${gameId}` as Href)}>
                  <Text style={styles.report}>{t.chat.report}</Text>
                </Pressable>
              )}
            </View>
          </Card>
        );
      })}
      <ErrorText text={error} />
    </Page>
  );
}

const styles = StyleSheet.create({
  author: { ...Typography.label, fontWeight: '600', color: Colors.primaryText },
  text: { ...Typography.body, color: Colors.text },
  meta: { flexDirection: 'row', gap: Spacing.md },
  time: { ...Typography.label, color: Colors.textSecondary },
  report: { ...Typography.label, color: Colors.textSecondary, textDecorationLine: 'underline' },
});
