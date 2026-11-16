import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

export const VENUE_OVERLAP_CONSTRAINT = 'Game_venue_no_overlap';

/** Ищет признаки нарушения EXCLUDE-ограничения (SQLSTATE 23P01) в ошибке и её cause. */
export function isExclusionViolation(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 5) return false;
  const e = error as { code?: unknown; originalCode?: unknown; message?: unknown; meta?: unknown; cause?: unknown };
  if (e.code === '23P01' || e.originalCode === '23P01') return true;
  if (typeof e.message === 'string' && e.message.includes(VENUE_OVERLAP_CONSTRAINT)) return true;
  if (e.meta && JSON.stringify(e.meta).includes('23P01')) return true;
  return isExclusionViolation(e.cause, depth + 1);
}

/** Превращает известные ошибки Prisma в понятные HTTP-ответы вместо 500. */
export function mapPrismaError(error: unknown): { status: number; message: string } | null {
  if (isExclusionViolation(error)) {
    return { status: HttpStatus.CONFLICT, message: 'Venue is already occupied at this time' };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return { status: HttpStatus.CONFLICT, message: 'Record already exists' };
      case 'P2003':
        return { status: HttpStatus.CONFLICT, message: 'Related records prevent this operation' };
      case 'P2025':
        return { status: HttpStatus.NOT_FOUND, message: 'Record not found' };
    }
  }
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
      response.status(mapped.status).json({ statusCode: mapped.status, message: mapped.message });
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' });
  }
}
