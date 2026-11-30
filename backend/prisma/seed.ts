// Демо-данные SquadGo. Сид идемпотентен: его можно запускать при каждом старте Docker.
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient, type UserRole } from '../src/generated/prisma/client.js';
import { SETTING_DEFAULTS } from '../src/common/settings/settings.service.js';
import { redisConnection } from '../src/common/queue/queue.service.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required');
const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const redis = new Redis(redisUrl);
const queue = new Queue('games', { connection: redisConnection(redisUrl) });

// Площадки в Казахстане: с 2024 года во всей стране UTC+5 (NFR-08 — в базе UTC).
const OFFSET = 5;
const at = (dayOffset: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dayOffset);
  d.setUTCHours(hour - OFFSET, minute, 0, 0);
  return d;
};

// Города и их районы (ru, kk). Город хранится в районе: [город ru, город kk, район ru, район kk].
const CITIES: Array<[string, string, Array<[string, string]>]> = [
  ['Алматы', 'Алматы', [
    ['Алмалинский', 'Алмалы'],
    ['Ауэзовский', 'Әуезов'],
    ['Бостандыкский', 'Бостандық'],
    ['Жетысуский', 'Жетісу'],
    ['Медеуский', 'Медеу'],
    ['Наурызбайский', 'Наурызбай'],
    ['Турксибский', 'Түрксіб'],
    ['Алатауский', 'Алатау'],
  ]],
  ['Астана', 'Астана', [
    ['Алматинский', 'Алматы'],
    ['Байконурский', 'Байқоңыр'],
    ['Есильский', 'Есіл'],
    ['Сарыаркинский', 'Сарыарқа'],
    ['Нура', 'Нұра'],
  ]],
  ['Шымкент', 'Шымкент', [
    ['Абайский', 'Абай'],
    ['Аль-Фарабийский', 'Әл-Фараби'],
    ['Енбекшинский', 'Еңбекші'],
    ['Каратауский', 'Қаратау'],
    ['Туран', 'Тұран'],
  ]],
  ['Караганда', 'Қарағанды', [
    ['им. Казыбек би', 'Қазыбек би атындағы'],
    ['Алихана Бокейханова', 'Әлихан Бөкейханов'],
  ]],
  ['Актобе', 'Ақтөбе', [
    ['Астана', 'Астана'],
    ['Алматы', 'Алматы'],
  ]],
];
const SPORTS: Array<[string, string]> = [
  ['Футбол', 'Футбол'],
  ['Баскетбол', 'Баскетбол'],
  ['Волейбол', 'Волейбол'],
  ['Теннис', 'Теннис'],
];

async function gatewayCard(number: string, behaviour: string) {
  const token = `tok_${randomUUID().replace(/-/g, '')}`;
  await redis.set(`gw:card:${token}`, JSON.stringify({ last4: number.slice(-4), behaviour }));
  return token;
}

async function user(data: { phone: string; email: string; name: string; role: UserRole; card?: [string, string]; payout?: boolean }) {
  const passwordHash = await bcrypt.hash('Password123!', 12);
  const u = await prisma.user.upsert({
    where: { phone: data.phone },
    update: { role: data.role, isBlocked: false },
    create: { phone: data.phone, email: data.email, passwordHash, name: data.name, role: data.role, language: 'ru', consentAt: new Date() },
  });
  if (data.card && !(await prisma.paymentCard.count({ where: { userId: u.id, isActive: true } }))) {
    await prisma.paymentCard.create({ data: { userId: u.id, cardToken: await gatewayCard(...data.card), cardLast4: data.card[0].slice(-4) } });
  }
  if (data.payout && !u.payoutToken) {
    const token = `pyt_${randomUUID().replace(/-/g, '')}`;
    await redis.set(`gw:payout:${token}`, '0001');
    await prisma.user.update({ where: { id: u.id }, data: { payoutToken: token } });
  }
  return u;
}

async function hold(bookingId: number, amount: Prisma.Decimal) {
  const ref = `hold_${randomUUID().replace(/-/g, '')}`;
  await redis.set(`gw:hold:${ref}`, JSON.stringify({ amount: Number(amount), state: 'held', valid: true }));
  await prisma.paymentOperation.create({
    data: { bookingId, type: 'HOLD', amount, status: 'SUCCESS', gatewayResponse: JSON.stringify({ ok: true, ref }), idempotencyKey: `booking:${bookingId}:hold:seed-${ref}` },
  });
  return ref;
}

async function main() {
  for (const [cityRu, cityKk, list] of CITIES) {
    for (const [nameRu, nameKk] of list) {
      await prisma.district.upsert({ where: { cityRu_nameRu: { cityRu, nameRu } }, update: { cityKk, nameKk }, create: { cityRu, cityKk, nameRu, nameKk } });
    }
  }
  if (!(await prisma.sport.count())) await prisma.sport.createMany({ data: SPORTS.map(([nameRu, nameKk]) => ({ nameRu, nameKk })) });
  for (const [key, s] of Object.entries(SETTING_DEFAULTS)) {
    await prisma.appSetting.upsert({ where: { key }, update: {}, create: { key, value: s.value, description: s.description } });
  }
  const districts = await prisma.district.findMany({ orderBy: { id: 'asc' } });
  const sports = await prisma.sport.findMany({ orderBy: { id: 'asc' } });
  const bostandyk = districts.find((d) => d.cityRu === 'Алматы' && d.nameRu === 'Бостандыкский')!;
  const almaly = districts.find((d) => d.cityRu === 'Алматы' && d.nameRu === 'Алмалинский')!;
  const yesil = districts.find((d) => d.cityRu === 'Астана' && d.nameRu === 'Есильский')!;

  const admin = await user({ phone: '+77000000001', email: 'admin@squadgo.local', name: 'Администратор', role: 'ADMIN' });
  const landlord = await user({ phone: '+77010000002', email: 'landlord@squadgo.local', name: 'Арман Исаев', role: 'LANDLORD', payout: true });
  const player = await user({ phone: '+77020000003', email: 'player@squadgo.local', name: 'Алексей Морозов', role: 'PLAYER', card: ['4242424242424242', 'ok'] });
  const daniyar = await user({ phone: '+77020000004', email: 'daniyar@squadgo.local', name: 'Данияр А.', role: 'PLAYER', card: ['4242424242424242', 'ok'] });
  await user({ phone: '+77020000005', email: 'ruslan@squadgo.local', name: 'Руслан К.', role: 'PLAYER', card: ['4000000000009995', 'insufficient'] });
  const aidar = await user({ phone: '+77020000006', email: 'aidar@squadgo.local', name: 'Айдар С.', role: 'PLAYER', card: ['4242424242424242', 'ok'] });
  const timur = await user({ phone: '+77020000007', email: 'timur@squadgo.local', name: 'Тимур Б.', role: 'PLAYER', card: ['4242424242424242', 'ok'] });
  const yerzhan = await user({ phone: '+77020000008', email: 'yerzhan@squadgo.local', name: 'Ержан М.', role: 'PLAYER', card: ['4242424242424242', 'ok'] });
  const nurlan = await user({ phone: '+77020000009', email: 'nurlan@squadgo.local', name: 'Нурлан Ж.', role: 'PLAYER', card: ['4242424242424242', 'ok'] });

  const venueData = [
    { name: 'Спортцентр «Старт»', address: 'ул. Абая, 100', districtId: bostandyk.id },
    { name: 'Зал «Парк»', address: 'пр. Достык, 45', districtId: almaly.id },
    { name: 'Арена «Есиль»', address: 'пр. Мангилик Ел, 20', districtId: yesil.id },
  ];
  const venues = [];
  for (const v of venueData) {
    venues.push((await prisma.venue.findFirst({ where: { ownerId: landlord.id, name: v.name } })) ?? (await prisma.venue.create({ data: { ...v, ownerId: landlord.id } })));
  }

  // Свободные часы на неделю вперёд (FR-10): 18:00–19:30, 19:30–21:00, 21:00–22:30 по времени площадки.
  const times: Array<[number, number, number, number]> = [[18, 0, 19, 30], [19, 30, 21, 0], [21, 0, 22, 30]];
  for (const venue of venues) {
    // Площадку, удалённую арендодателем, сид не восстанавливает и часы на ней не публикует.
    if (venue.deletedAt) continue;
    for (let day = 1; day <= 6; day++) {
      for (const [h1, m1, h2, m2] of times) {
        const startTime = at(day, h1, m1);
        if (await prisma.venueSlot.findFirst({ where: { venueId: venue.id, startTime } })) continue;
        // Пересечение с часами, которые арендодатель опубликовал вручную, пропускаем (EXCLUDE-ограничение).
        await prisma.venueSlot
          .create({ data: { venueId: venue.id, startTime, endTime: at(day, h2, m2), pricePerHour: new Prisma.Decimal(venue.name.includes('Старт') ? 20000 : 16000) } })
          .catch(() => undefined);
      }
    }
  }

  // Демо-игры: лента всегда заполнена к показу. Если будущих открытых игр меньше трёх — добавляем
  // игры от разных организаторов (Организатор и часть участников уже заморозили места).
  const upcoming = await prisma.game.count({ where: { status: 'OPEN', venueSlot: { startTime: { gt: new Date(Date.now() + 4 * 3600_000) } } } });
  if (upcoming < 3) {
    const demo = [
      { venue: venues[0], day: 1, h: 19, m: 30, sport: sports[0], seats: 10, min: 8, price: 3500, organizer: aidar, extra: [daniyar] },
      { venue: venues[1], day: 1, h: 21, m: 0, sport: sports[0], seats: 4, min: 4, price: 4000, organizer: aidar, extra: [daniyar] },
      { venue: venues[1], day: 2, h: 19, m: 30, sport: sports[1], seats: 10, min: 10, price: 3000, organizer: daniyar, extra: [aidar] },
      { venue: venues[0], day: 3, h: 18, m: 0, sport: sports[2], seats: 12, min: 8, price: 2500, organizer: player, extra: [daniyar, aidar] },
    ];
    for (const g of demo) {
      const slot = await prisma.venueSlot.findFirst({ where: { venueId: g.venue.id, status: 'PUBLISHED', startTime: at(g.day, g.h, g.m) } });
      if (!slot) continue;
      const price = new Prisma.Decimal(g.price);
      const game = await prisma.game.create({ data: { organizerId: g.organizer.id, venueSlotId: slot.id, sportId: g.sport.id, seatsTotal: g.seats, minPlayers: g.min, pricePerSeat: price } });
      await prisma.venueSlot.update({ where: { id: slot.id }, data: { status: 'BLOCKED' } });
      for (const p of [g.organizer, ...g.extra]) {
        const card = await prisma.paymentCard.findFirst({ where: { userId: p.id, isActive: true } });
        const booking = await prisma.booking.create({ data: { gameId: game.id, playerId: p.id, cardId: card?.id, amount: price, status: 'CANCELLED' } });
        await prisma.booking.update({ where: { id: booking.id }, data: { status: 'HELD', holdRef: await hold(booking.id, price) } });
      }
      await queue.add('deadline', { name: 'deadline', gameId: game.id }, { jobId: `deadline-${game.id}`, delay: Math.max(0, slot.startTime.getTime() - 3 * 3600_000 - Date.now()) });
      await queue.add('complete', { name: 'complete', gameId: game.id }, { jobId: `complete-${game.id}`, delay: Math.max(0, slot.endTime.getTime() - Date.now()) });
    }
  }

  // Игра, где не хватает одного участника: 6 мест, 5 заморожено. Кто займёт последнее место, тот соберёт
  // состав — воркер сразу выполнит списание у всех (FR-07). Организатор — Тимур, поэтому место свободно
  // для Алексея и любого нового игрока.
  const oneLeft = await prisma.game.count({ where: { status: 'OPEN', organizerId: timur.id, venueSlot: { startTime: { gt: new Date(Date.now() + 4 * 3600_000) } } } });
  if (!oneLeft) {
    const slot =
      (await prisma.venueSlot.findFirst({ where: { venueId: venues[0].id, status: 'PUBLISHED', startTime: at(2, 21, 0) } })) ??
      (await prisma.venueSlot.findFirst({ where: { venueId: venues[0].id, status: 'PUBLISHED', startTime: { gt: new Date(Date.now() + 24 * 3600_000) } }, orderBy: { startTime: 'asc' } }));
    if (slot) {
      const price = new Prisma.Decimal(5000);
      const game = await prisma.game.create({ data: { organizerId: timur.id, venueSlotId: slot.id, sportId: sports[0].id, seatsTotal: 6, minPlayers: 6, pricePerSeat: price } });
      await prisma.venueSlot.update({ where: { id: slot.id }, data: { status: 'BLOCKED' } });
      for (const p of [timur, yerzhan, nurlan, aidar, daniyar]) {
        const card = await prisma.paymentCard.findFirst({ where: { userId: p.id, isActive: true } });
        const booking = await prisma.booking.create({ data: { gameId: game.id, playerId: p.id, cardId: card?.id, amount: price, status: 'CANCELLED' } });
        await prisma.booking.update({ where: { id: booking.id }, data: { status: 'HELD', holdRef: await hold(booking.id, price) } });
      }
      await queue.add('deadline', { name: 'deadline', gameId: game.id }, { jobId: `deadline-${game.id}`, delay: Math.max(0, slot.startTime.getTime() - 3 * 3600_000 - Date.now()) });
      await queue.add('complete', { name: 'complete', gameId: game.id }, { jobId: `complete-${game.id}`, delay: Math.max(0, slot.endTime.getTime() - Date.now()) });
    }
  }

  // Игра в Астане: в ленте видно, что площадки есть в разных городах.
  const astanaOpen = await prisma.game.count({ where: { status: 'OPEN', venueSlot: { venueId: venues[2].id, startTime: { gt: new Date(Date.now() + 4 * 3600_000) } } } });
  if (!astanaOpen) {
    const slot = await prisma.venueSlot.findFirst({ where: { venueId: venues[2].id, status: 'PUBLISHED', startTime: { gt: new Date(Date.now() + 24 * 3600_000) } }, orderBy: { startTime: 'asc' } });
    if (slot) {
      const price = new Prisma.Decimal(2500);
      const game = await prisma.game.create({ data: { organizerId: daniyar.id, venueSlotId: slot.id, sportId: sports[2].id, seatsTotal: 8, minPlayers: 6, pricePerSeat: price } });
      await prisma.venueSlot.update({ where: { id: slot.id }, data: { status: 'BLOCKED' } });
      const card = await prisma.paymentCard.findFirst({ where: { userId: daniyar.id, isActive: true } });
      const booking = await prisma.booking.create({ data: { gameId: game.id, playerId: daniyar.id, cardId: card?.id, amount: price, status: 'CANCELLED' } });
      await prisma.booking.update({ where: { id: booking.id }, data: { status: 'HELD', holdRef: await hold(booking.id, price) } });
      await queue.add('deadline', { name: 'deadline', gameId: game.id }, { jobId: `deadline-${game.id}`, delay: Math.max(0, slot.startTime.getTime() - 3 * 3600_000 - Date.now()) });
      await queue.add('complete', { name: 'complete', gameId: game.id }, { jobId: `complete-${game.id}`, delay: Math.max(0, slot.endTime.getTime() - Date.now()) });
    }
  }

  // Демо-история для показа: завершённая игра (окно оценок и явки открыто 24 часа), выплата арендодателю,
  // переписка в чате, жалоба в очереди модерации и уведомления.
  if (!(await prisma.game.count({ where: { status: 'COMPLETED' } }))) {
    const end = new Date(Date.now() - 2 * 3600_000);
    end.setUTCMinutes(0, 0, 0);
    const start = new Date(end.getTime() - 90 * 60_000);
    const slot = await prisma.venueSlot.create({ data: { venueId: venues[1].id, startTime: start, endTime: end, pricePerHour: new Prisma.Decimal(16000), status: 'BLOCKED' } }).catch(() => null);
    if (slot) {
      const price = new Prisma.Decimal(3000);
      const game = await prisma.game.create({ data: { organizerId: aidar.id, venueSlotId: slot.id, sportId: sports[0].id, seatsTotal: 3, minPlayers: 3, pricePerSeat: price, status: 'COMPLETED' } });
      for (const p of [aidar, player, daniyar]) {
        const card = await prisma.paymentCard.findFirst({ where: { userId: p.id, isActive: true } });
        const booking = await prisma.booking.create({ data: { gameId: game.id, playerId: p.id, cardId: card?.id, amount: price, status: 'CANCELLED' } });
        const ref = await hold(booking.id, price);
        await redis.set(`gw:hold:${ref}`, JSON.stringify({ amount: 3000, state: 'captured', valid: true }));
        await prisma.paymentOperation.create({ data: { bookingId: booking.id, type: 'CAPTURE', amount: price, status: 'SUCCESS', gatewayResponse: JSON.stringify({ ok: true, ref }), idempotencyKey: `booking:${booking.id}:capture:seed-${ref}` } });
        await prisma.booking.update({ where: { id: booking.id }, data: { status: 'PAID', holdRef: ref } });
      }
      const payout = await prisma.payout.create({
        data: { gameId: game.id, landlordId: landlord.id, grossAmount: new Prisma.Decimal(9000), commissionAmount: new Prisma.Decimal(450), payoutAmount: new Prisma.Decimal(8550), status: 'PAID', paidAt: new Date() },
      });
      await prisma.paymentOperation.create({ data: { payoutId: payout.id, type: 'PAYOUT', amount: new Prisma.Decimal(8550), status: 'SUCCESS', gatewayResponse: JSON.stringify({ ok: true }), idempotencyKey: `payout:${payout.id}:payout:seed` } });
      await prisma.notification.createMany({
        data: [
          { userId: player.id, gameId: game.id, type: 'booking_confirmed', sentAt: new Date(start.getTime() - 26 * 3600_000) },
          { userId: player.id, gameId: game.id, type: 'game_full', sentAt: new Date(start.getTime() - 20 * 3600_000) },
          { userId: player.id, gameId: game.id, type: 'game_completed', sentAt: end },
        ],
      });
    }

    // Переписка в игре, где Алексей — Организатор, и жалоба на одно сообщение.
    const chatGame = await prisma.game.findFirst({ where: { organizerId: player.id, status: 'OPEN' }, orderBy: { id: 'desc' } });
    if (chatGame) {
      const t0 = Date.now() - 3600_000;
      await prisma.chatMessage.create({ data: { gameId: chatGame.id, authorId: player.id, text: 'Всем привет! Встречаемся у входа за 10 минут до начала.', sentAt: new Date(t0) } });
      await prisma.chatMessage.create({ data: { gameId: chatGame.id, authorId: aidar.id, text: 'Отлично, возьму мяч и манишки.', sentAt: new Date(t0 + 120_000) } });
      const rude = await prisma.chatMessage.create({ data: { gameId: chatGame.id, authorId: daniyar.id, text: 'Кто опоздает — будет стоять на воротах весь матч, понятно?!', sentAt: new Date(t0 + 240_000) } });
      await prisma.complaint.create({ data: { authorId: aidar.id, targetMessageId: rude.id, reason: 'Оскорбления или агрессия: грубый тон в чате игры' } });
    }
  }

  console.log('Seed completed. Пароль для входа по email: Password123!');
  console.log(`Администратор: ${admin.phone} / admin@squadgo.local`);
  console.log(`Арендодатель:  ${landlord.phone} / landlord@squadgo.local`);
  console.log(`Игрок:         ${player.phone} / player@squadgo.local (карта 4242)`);
  console.log('Игрок с картой без средств: +77020000005 / ruslan@squadgo.local (карта 9995)');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await queue.close();
    redis.disconnect();
  });
