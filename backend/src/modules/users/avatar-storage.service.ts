import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { fail } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';

const MAX_UPLOAD = 5 * 1024 * 1024;
const AVATAR_NAME = /^[a-f0-9]{32}\.webp$/;
const PREFIX = '/api/users/avatars/';

function ownedFile(url: string | null): string | null {
  if (!url?.startsWith(PREFIX)) return null;
  const filename = url.slice(PREFIX.length);
  return AVATAR_NAME.test(filename) ? filename : null;
}

@Injectable()
export class AvatarStorageService {
  constructor(private readonly prisma: PrismaService) {}

  storagePath() {
    return process.env.AVATAR_STORAGE_DIR ?? '/app/uploads/avatars';
  }

  validateFilename(filename: string) {
    if (!AVATAR_NAME.test(filename)) {
      fail(404, 'AVATAR_NOT_FOUND', 'Фотография не найдена');
    }
  }

  private async deleteOwned(url: string | null) {
    const filename = ownedFile(url);
    if (!filename) return;

    await unlink(join(this.storagePath(), filename)).catch(() => undefined);
  }

  async replace(userId: number, buffer: Buffer) {
    if (!buffer?.length || buffer.length > MAX_UPLOAD) {
      fail(413, 'AVATAR_TOO_LARGE', 'Файл должен быть не больше 5 МБ');
    }

    let normalized: Buffer;

    try {
      const metadata = await sharp(buffer, {
        limitInputPixels: 25_000_000,
        failOn: 'error',
      }).metadata();

      if (!['jpeg', 'png', 'webp'].includes(metadata.format ?? '')) {
        throw new Error('Unsupported format');
      }

      normalized = await sharp(buffer, {
        limitInputPixels: 25_000_000,
        failOn: 'error',
      })
        .rotate()
        .resize(512, 512, {
          fit: 'cover',
          position: 'attention',
        })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      fail(
        415,
        'AVATAR_INVALID',
        'Поддерживаются только JPEG, PNG и WebP',
      );
    }

    const previous = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { photoUrl: true },
    });

    if (!previous) {
      fail(404, 'USER_NOT_FOUND', 'Пользователь не найден');
    }

    await mkdir(this.storagePath(), { recursive: true });

    const filename = `${randomBytes(16).toString('hex')}.webp`;
    const absolutePath = join(this.storagePath(), filename);
    const photoUrl = `${PREFIX}${filename}`;

    await writeFile(absolutePath, normalized, {
      flag: 'wx',
      mode: 0o644,
    });

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { photoUrl },
      });
    } catch (error) {
      await unlink(absolutePath).catch(() => undefined);
      throw error;
    }

    await this.deleteOwned(previous.photoUrl);

    return photoUrl;
  }

  async remove(userId: number) {
    const previous = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { photoUrl: true },
    });

    if (!previous) {
      fail(404, 'USER_NOT_FOUND', 'Пользователь не найден');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { photoUrl: null },
    });

    await this.deleteOwned(previous.photoUrl);
  }
}
