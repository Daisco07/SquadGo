import { HttpException } from '@nestjs/common';

/**
 * Ошибка API с машиночитаемым кодом. Приложение показывает текст по коду на выбранном языке (NFR-06),
 * а message — запасной русский текст.
 */
export function fail(status: number, code: string, message: string): never {
  throw new HttpException({ statusCode: status, code, message }, status);
}
