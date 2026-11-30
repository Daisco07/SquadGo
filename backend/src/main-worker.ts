import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Worker } from 'bullmq';
import { CoreModule } from './core.module.js';
import { GAMES_QUEUE, redisConnection, type GameJob } from './common/queue/queue.service.js';
import { LifecycleService } from './modules/games/lifecycle.service.js';
import { PaymentRecoveryService } from './modules/payments/payment-recovery.service.js';
import { readPaymentRecoveryConfig } from './modules/payments/payment-recovery.config.js';

/**
 * Воркер (отдельный процесс, неделя 9): таймер за 3 часа, Capture, завершение игры и выплаты.
 * Расчёты идут по UTC на сервере, а не по времени устройства (UC-09).
 */
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(CoreModule, { logger: ['log', 'warn', 'error'] });
  const lifecycle = app.get(LifecycleService);
  const logger = new Logger('Worker');

  const worker = new Worker<GameJob>(
    GAMES_QUEUE,
    async (job) => {
      const { name, gameId } = job.data;
      const result =
        name === 'deadline' ? await lifecycle.deadline(gameId)
        : name === 'capture' ? await lifecycle.capture(gameId, 'full')
        : name === 'complete' ? await lifecycle.complete(gameId)
        : await lifecycle.payout(gameId);
      logger.log(`${name} game=${gameId} → ${result}`);
      return result;
    },
    { connection: redisConnection(process.env.REDIS_URL ?? 'redis://localhost:6379'), concurrency: 4 },
  );

  worker.on('failed', (job, err) => logger.error(`${job?.name} game=${job?.data.gameId} failed: ${err.message}`));
  logger.log('SquadGo worker started');

  // Payment recovery is disabled unless explicitly configured.
  const recoveryConfig = readPaymentRecoveryConfig(process.env);
  let recoveryTimer: ReturnType<typeof setInterval> | undefined;
  let recoveryInProgress = false;

  if (recoveryConfig.mode !== 'off') {
    const recovery = app.get(PaymentRecoveryService);

    const runRecovery = async () => {
      if (recoveryInProgress) return;

      recoveryInProgress = true;

      try {
        const report = await recovery.runBatch(recoveryConfig);

        logger.log(
          `Payment recovery ${report.mode}: ` +
          `scanned=${report.scanned} ` +
          `reconciled=${report.reconciled} ` +
          `unresolved=${report.unresolved} ` +
          `errors=${report.errors}`,
        );
      } catch (error) {
        logger.error(`Payment recovery scan failed: ${String(error)}`);
      } finally {
        recoveryInProgress = false;
      }
    };

    recoveryTimer = setInterval(() => {
      void runRecovery();
    }, recoveryConfig.intervalMs);

    recoveryTimer.unref();
    void runRecovery();
  }

  const stop = async () => {
    if (recoveryTimer) clearInterval(recoveryTimer);
    await worker.close();
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());
}

void bootstrap();
