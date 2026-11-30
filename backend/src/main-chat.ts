import 'reflect-metadata';
import { HttpException, Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { createAdapter } from '@socket.io/redis-adapter';
import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { CoreModule } from './core.module.js';
import type { AccessPayload } from './common/auth/auth-user.js';
import { RedisService } from './common/redis/redis.service.js';
import { ChatService } from './modules/chat/chat.service.js';

@Module({ imports: [CoreModule], providers: [ChatService] })
class ChatModule {}

type ChatSocket = Socket & { data: { userId: number } };

const errorOf = (e: unknown) =>
  e instanceof HttpException ? (e.getResponse() as { code?: string; message?: string }) : { code: 'INTERNAL', message: 'Ошибка чата' };

/**
 * Сервис чата — отдельный процесс (неделя 9, NFR-03). WebSocket через Socket.IO, комнаты по game_id,
 * несколько экземпляров синхронизируются через Redis adapter. Права проверяются при входе и каждой отправке (UC-05).
 */
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(ChatModule, { logger: ['log', 'warn', 'error'] });
  const chat = app.get(ChatService);
  const jwt = app.get(JwtService);
  const redis = app.get(RedisService);
  const logger = new Logger('Chat');

  const http = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ name: 'SquadGo chat', status: 'ok' }));
  });
  const io = new Server(http, { path: '/chat', cors: { origin: (process.env.CORS_ORIGINS ?? 'http://localhost:8081').split(',') } });
  const pub = redis.client.duplicate();
  const sub = redis.client.duplicate();
  io.adapter(createAdapter(pub, sub));

  // События из API (сообщение через REST, отмена брони, исключение, блокировка).
  const events = redis.client.duplicate();
  await events.subscribe('chat:events');
  events.on('message', async (_channel, raw) => {
    const event = JSON.parse(raw) as { type: 'message'; gameId: number; message: unknown } | { type: 'revoke'; gameId: number; userId: number };
    if (event.type === 'message') {
      io.to(`game:${event.gameId}`).local.emit('message', event.message);
    } else {
      for (const s of await io.in(`game:${event.gameId}`).fetchSockets()) {
        if (s.data.userId === event.userId) {
          s.leave(`game:${event.gameId}`);
          s.emit('revoked', { gameId: event.gameId });
        }
      }
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth as { token?: string }).token ?? '';
      const payload = await jwt.verifyAsync<AccessPayload>(token);
      if (payload.typ !== 'access') throw new Error('bad token');
      (socket as ChatSocket).data.userId = payload.sub;
      next();
    } catch {
      next(new Error('TOKEN_INVALID'));
    }
  });

  io.on('connection', (raw) => {
    const socket = raw as ChatSocket;
    const userId = socket.data.userId;

    socket.on('join', async (body: { gameId: number }, ack?: (r: unknown) => void) => {
      try {
        const history = await chat.history(Number(body.gameId), userId);
        await socket.join(`game:${Number(body.gameId)}`);
        ack?.({ ok: true, history });
      } catch (e) {
        ack?.({ ok: false, error: errorOf(e) });
      }
    });

    socket.on('message', async (body: { gameId: number; text: string }, ack?: (r: unknown) => void) => {
      try {
        // Право отправки проверяется заново: бронь могли отменить, пользователя — заблокировать.
        const message = await chat.send(Number(body.gameId), userId, String(body.text ?? ''));
        ack?.({ ok: true, message });
      } catch (e) {
        socket.leave(`game:${Number(body.gameId)}`);
        ack?.({ ok: false, error: errorOf(e) });
      }
    });
  });

  const port = Number(process.env.CHAT_PORT ?? 3001);
  http.listen(port, '0.0.0.0', () => logger.log(`SquadGo chat: ws://localhost:${port}/chat`));
}

void bootstrap();
