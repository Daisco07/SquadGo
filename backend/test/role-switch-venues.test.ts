import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UsersService } from '../src/modules/users/users.service.js';

test('changing roles preserves owned venues', async () => {
  const venues = [
    { id: 101, ownerId: 42, deletedAt: null },
    { id: 102, ownerId: 42, deletedAt: new Date() },
  ];

  const originalVenues = JSON.stringify(venues);
  let role: 'PLAYER' | 'LANDLORD' = 'LANDLORD';
  let completedAt: Date | null = new Date();

  const prisma = {
    user: {
      findUnique: async () => ({
        id: 42,
        role,
        name: 'Test User',
        city: 'Astana',
        district: 'Yesil',
        sports: ['Football'],
        level: 'AMATEUR',
        profileCompletedAt: completedAt,
      }),
      update: async ({
        data,
      }: {
        data: {
          role: 'PLAYER' | 'LANDLORD';
          profileCompletedAt: Date | null;
        };
      }) => {
        role = data.role;
        completedAt = data.profileCompletedAt;
        return {};
      },
    },
    venue: {
      count: async () => {
        throw new Error('Role switching must not query venue count');
      },
      deleteMany: async () => {
        throw new Error('Role switching must not delete venues');
      },
    },
  } as unknown as ConstructorParameters<typeof UsersService>[0];

  const service = new UsersService(prisma);

  service.me = async () => ({
    role,
    profileCompletedAt: completedAt,
  } as Awaited<ReturnType<UsersService['me']>>);

  const player = await service.changeRole(42, 'PLAYER');
  assert.equal(player.role, 'PLAYER');
  assert.equal(JSON.stringify(venues), originalVenues);

  const landlord = await service.changeRole(42, 'LANDLORD');
  assert.equal(landlord.role, 'LANDLORD');
  assert.equal(JSON.stringify(venues), originalVenues);
});
