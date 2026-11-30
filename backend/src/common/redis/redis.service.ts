import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { fail } from '../errors.js';

const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`;

/**
 * Redis: SMS-коды и refresh-токены, блокировки и канал событий чата (неделя 9: «очереди, блокировки, коды»).
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor(config: ConfigService) {
    this.client = new Redis(config.get<string>('REDIS_URL') ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
  }

  /**
   * Короткая блокировка ресурса (например, игры при занятии места): не даёт двум игрокам
   * одновременно занять последнее место (FR-12, слайд 6 недели 9).
   */
  async withLock<T>(key: string, fn: () => Promise<T>, ttlMs = 15_000, waitMs = 5_000): Promise<T> {
    const token = randomUUID();
    const started = Date.now();
    while (!(await this.client.set(`lock:${key}`, token, 'PX', ttlMs, 'NX'))) {
      if (Date.now() - started > waitMs) fail(409, 'BUSY', 'Операция уже выполняется, попробуйте ещё раз');
      await new Promise((r) => setTimeout(r, 50));
    }
    try {
      return await fn();
    } finally {
      await this.client.eval(RELEASE, 1, `lock:${key}`, token);
    }
  }

  /** Событие для сервиса чата (отдельный процесс): новое сообщение или отзыв доступа. */
  publishChat(event: { type: 'message'; gameId: number; message: unknown } | { type: 'revoke'; gameId: number; userId: number }) {
    return this.client.publish('chat:events', JSON.stringify(event));
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }
}
