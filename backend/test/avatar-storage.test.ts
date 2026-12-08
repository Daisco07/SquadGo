import assert from 'node:assert/strict';
import { test } from 'node:test';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { AvatarStorageService } from '../src/modules/users/avatar-storage.service.js';

test('avatar replacement, validation and removal', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'squadgo-avatar-'));
  const previousEnv = process.env.AVATAR_STORAGE_DIR;

  process.env.AVATAR_STORAGE_DIR = directory;

  t.after(async () => {
    if (previousEnv === undefined) {
      delete process.env.AVATAR_STORAGE_DIR;
    } else {
      process.env.AVATAR_STORAGE_DIR = previousEnv;
    }

    await rm(directory, { recursive: true, force: true });
  });

  let currentPhoto: string | null = null;

  const prisma = {
    user: {
      findUnique: async () => ({ photoUrl: currentPhoto }),
      update: async ({ data }: { data: { photoUrl: string | null } }) => {
        currentPhoto = data.photoUrl;
        return {};
      },
    },
  };

  const service = new AvatarStorageService(prisma as never);

  const image = await sharp({
    create: {
      width: 20,
      height: 20,
      channels: 3,
      background: '#33bb66',
    },
  })
    .png()
    .toBuffer();

  const first = await service.replace(42, image);

  assert.match(first, /^\/api\/users\/avatars\/[a-f0-9]{32}\.webp$/);

  const firstFile = join(directory, first.split('/').pop()!);
  const saved = await readFile(firstFile);
  const metadata = await sharp(saved).metadata();

  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 512);

  const second = await service.replace(42, image);
  assert.notEqual(second, first);
  await assert.rejects(() => access(firstFile));

  await assert.rejects(
    () => service.replace(42, Buffer.from('not an image')),
  );

  assert.equal(currentPhoto, second);

  await service.remove(42);
  assert.equal(currentPhoto, null);

  const secondFile = join(directory, second.split('/').pop()!);
  await assert.rejects(() => access(secondFile));
});
