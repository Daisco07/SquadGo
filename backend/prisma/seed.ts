import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

// Демо-площадка в Алматы (UTC+5, без перехода на летнее время). Считаем время явно в этом поясе,
// иначе в Docker-контейнере (UTC) «19:00» превращалось в 00:00 по местному времени.
const ALMATY_OFFSET_HOURS = 5;

const addDays = (days: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hour - ALMATY_OFFSET_HOURS, minute, 0, 0);
  return date;
};

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 12);

  const landlord = await prisma.user.upsert({
    where: { email: 'landlord@squadgo.local' },
    update: { role: 'LANDLORD' },
    create: {
      email: 'landlord@squadgo.local',
      passwordHash,
      firstName: 'Арман',
      lastName: 'Исаев',
      role: 'LANDLORD',
      city: 'Алматы',
      district: 'Бостандыкский район',
      sports: ['⚽ Футбол', '🏀 Баскетбол'],
    },
  });

  const player = await prisma.user.upsert({
    where: { email: 'player@squadgo.local' },
    update: {},
    create: {
      email: 'player@squadgo.local',
      passwordHash,
      firstName: 'Алексей',
      lastName: 'Морозов',
      role: 'PLAYER',
      city: 'Алматы',
      district: 'Бостандыкский район',
      level: 'Любитель',
      sports: ['⚽ Футбол'],
    },
  });

  const venue = await prisma.venue.upsert({
    where: { id: '11111111-1111-4111-8111-111111111111' },
    update: {},
    create: {
      id: '11111111-1111-4111-8111-111111111111',
      ownerId: landlord.id,
      name: 'Спортцентр «Старт»',
      city: 'Алматы',
      district: 'Бостандыкский район',
      address: 'ул. Абая, 100',
      description: 'Демо-площадка SquadGo',
      pricePerHour: 20000,
    },
  });

  const games = [
    {
      id: '21111111-1111-4111-8111-111111111111',
      sport: '⚽ Футбол',
      title: 'Вечерний футбол 5 × 5',
      level: 'Любитель',
      pricePerSeat: 3500,
      seatsTotal: 10,
      startAt: addDays(1, 19),
      endAt: addDays(1, 20, 30),
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      sport: '🏀 Баскетбол',
      title: 'Баскетбол после работы',
      level: 'Продвинутый',
      pricePerSeat: 3000,
      seatsTotal: 10,
      startAt: addDays(2, 20),
      endAt: addDays(2, 21, 30),
    },
    {
      id: '23333333-3333-4333-8333-333333333333',
      sport: '🏐 Волейбол',
      title: 'Волейбол в выходные',
      level: 'Любитель',
      pricePerSeat: 2500,
      seatsTotal: 12,
      startAt: addDays(3, 17, 30),
      endAt: addDays(3, 19),
    },
  ];

  for (const game of games) {
    await prisma.game.upsert({
      where: { id: game.id },
      update: {
        startAt: game.startAt,
        endAt: game.endAt,
        status: 'OPEN',
      },
      create: {
        ...game,
        organizerId: landlord.id,
        venueId: venue.id,
      },
    });
  }

  await prisma.favorite.upsert({
    where: {
      gameId_userId: {
        gameId: games[1].id,
        userId: player.id,
      },
    },
    create: { gameId: games[1].id, userId: player.id },
    update: {},
  });

  console.log('Seed completed');
  console.log('Player: player@squadgo.local / Password123!');
  console.log('Landlord: landlord@squadgo.local / Password123!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
