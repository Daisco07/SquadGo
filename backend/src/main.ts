import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter.js';

/**
 * Список разрешённых адресов для CORS (через запятую) из CORS_ORIGINS.
 * Нативному приложению CORS не нужен — он важен только для Expo Web и браузеров.
 */
function corsOrigins() {
  const raw = process.env.CORS_ORIGINS ?? 'http://localhost:8081,http://localhost:19006';
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // За Nginx адрес клиента приходит в X-Forwarded-For; без этого лимиты запросов считались бы
  // общими для всех пользователей (у всех был бы IP балансировщика).
  app.set('trust proxy', 1);

  app.setGlobalPrefix('api');
  app.use(helmet());
  app.enableCors({ origin: corsOrigins() });
  app.useGlobalFilters(new PrismaExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`SquadGo API: http://localhost:${port}/api`);
}

void bootstrap();
