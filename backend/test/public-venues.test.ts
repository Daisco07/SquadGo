import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VenuesService } from '../src/modules/venues/venues.service.js';

const astana = {
  id: 1,
  nameRu: 'Есиль',
  nameKk: 'Есіл',
  cityRu: 'Астана',
  cityKk: 'Астана',
};

const almaty = {
  id: 2,
  nameRu: 'Алмалинский',
  nameKk: 'Алмалы',
  cityRu: 'Алматы',
  cityKk: 'Алматы',
};

const venues = [
  {
    id: 10,
    name: 'Active Astana Venue',
    address: 'Address A',
    ownerId: 5,
    districtId: 1,
    deletedAt: null,
    district: astana,
  },
  {
    id: 11,
    name: 'Archived Venue',
    address: 'Address B',
    ownerId: 5,
    districtId: 1,
    deletedAt: new Date(),
    district: astana,
  },
  {
    id: 12,
    name: 'Active Almaty Venue',
    address: 'Address C',
    ownerId: 6,
    districtId: 2,
    deletedAt: null,
    district: almaty,
  },
];

test('public catalog excludes archived venues and filters cities', async () => {
  const prisma = {
    venue: {
      findMany: async (args: {
        where: {
          deletedAt: null;
          districtId?: number;
          district?: { cityRu: string };
        };
      }) => {
        assert.equal(args.where.deletedAt, null);

        return venues.filter((v) =>
          v.deletedAt === null &&
          (args.where.districtId === undefined ||
            v.districtId === args.where.districtId) &&
          (!args.where.district ||
            v.district.cityRu === args.where.district.cityRu),
        );
      },
    },
  };

  const service = new VenuesService(
    prisma as never,
    null as never,
    null as never,
    null as never,
  );

  assert.deepEqual(
    (await service.listPublic({})).map((v) => v.id),
    [10, 12],
  );

  assert.deepEqual(
    (await service.listPublic({ city: 'Астана' })).map((v) => v.id),
    [10],
  );

  assert.deepEqual(
    (await service.listPublic({ districtId: 2 })).map((v) => v.id),
    [12],
  );
});
