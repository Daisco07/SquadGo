import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

/** Ищет SQLSTATE в ошибке драйвера (адаптер pg кладёт его в cause / meta). */
export function sqlState(error: unknown, depth = 0): string | null {
  if (!error || typeof error !== 'object' || depth > 5) return null;
  const e = error as { code?: unknown; originalCode?: unknown; meta?: unknown; cause?: unknown; message?: unknown };
  for (const c of [e.originalCode, e.code]) if (typeof c === 'string' && /^[0-9A-Z]{5}$/.test(c) && !c.startsWith('P')) return c;
  if (e.meta) {
    const m = /\b(23P01|23505|23514|23503)\b/.exec(JSON.stringify(e.meta));
    if (m) return m[1];
  }
  if (typeof e.message === 'string') {
    const m = /\b(23P01|23505|23514|23503)\b/.exec(e.message);
    if (m) return m[1];
  }
  return sqlState(e.cause, depth + 1);
}

/** Превращает известные ошибки базы в понятные HTTP-ответы вместо 500. */
export function mapPrismaError(error: unknown): { status: number; code: string; message: string } | null {
  const state = sqlState(error);
  if (state === '23P01') return { status: 409, code: 'SLOT_OVERLAP', message: 'Интервал пересекается с другими часами площадки' };
  if (state === '23514') return { status: 400, code: 'CONSTRAINT_FAILED', message: 'Данные нарушают правила системы' };
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return { status: 409, code: 'ALREADY_EXISTS', message: 'Такая запись уже существует' };
      case 'P2003':
        return { status: 409, code: 'RELATED_RECORDS', message: 'Связанные записи не позволяют выполнить операцию' };
      case 'P2025':
        return { status: 404, code: 'NOT_FOUND', message: 'Запись не найдена' };
    }
  }
  if (state === '23505') return { status: 409, code: 'ALREADY_EXISTS', message: 'Такая запись уже существует' };
  return null;
}

@Catch()
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    const mapped = mapPrismaError(exception);
    if (mapped) {
      response.status(mapped.status).json({ statusCode: mapped.status, code: mapped.code, message: mapped.message });
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: 500, code: 'INTERNAL', message: 'Внутренняя ошибка сервера' });
  }
}
