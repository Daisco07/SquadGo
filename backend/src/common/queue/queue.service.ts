import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const GAMES_QUEUE = 'games';

/** Задания воркера (BullMQ): таймер за 3 часа, Capture, завершение игры, выплата. */
export type GameJob =
  | { name: 'deadline'; gameId: number } // за 3 часа до старта: набран ли минимум (FR-08, FR-14)
  | { name: 'capture'; gameId: number } // занято последнее место (FR-07)
  | { name: 'complete'; gameId: number } // время аренды закончилось (S-03)
  | { name: 'payout'; gameId: number }; // выплата арендодателю (FR-23)

export function redisConnection(url: string) {
  const u = new URL(url);
  return { host: u.hostname, port: Number(u.port || 6379), password: u.password || undefined, maxRetriesPerRequest: null };
}

@Injectable()
export class QueueService implements OnModuleDestroy {
  readonly queue: Queue;

  constructor(config: ConfigService) {
    this.queue = new Queue(GAMES_QUEUE, {
      connection: redisConnection(config.get<string>('REDIS_URL') ?? 'redis://localhost:6379'),
      defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: 1000, removeOnFail: 1000 },
    });
  }

  /** Добавляет задание; jobId детерминирован, поэтому повторное планирование не создаёт дублей. */
  async add(job: GameJob, runAt?: Date, suffix = '') {
    const delay = runAt ? Math.max(0, runAt.getTime() - Date.now()) : 0;
    await this.queue.add(job.name, job, { delay, jobId: `${job.name}-${job.gameId}${suffix}` });
  }

  async remove(name: GameJob['name'], gameId: number) {
    await this.queue.remove(`${name}-${gameId}`).catch(() => undefined);
  }

  async onModuleDestroy() {
    await this.queue.close().catch(() => undefined);
  }
}
