# SquadGo Backend

NestJS + PostgreSQL + Prisma 7 + JWT.

## 1. Create PostgreSQL database

Create an empty database named `squadgo` in pgAdmin or psql.

## 2. Environment

Copy `.env.example` to `.env` and put your PostgreSQL password into `DATABASE_URL`.

Example:

```env
PORT=3000
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/squadgo?schema=public"
JWT_SECRET="change-me-to-a-long-random-secret"
```

## 3. Install and initialize

```powershell
npm ci
npm run db:generate
npm run db:deploy   # применить миграции из prisma/migrations
npm run db:seed
```

Схема меняется только через миграции: после правки `schema.prisma` выполните
`npm run db:migrate -- --name <описание>` — это создаст новую миграцию в `prisma/migrations`.
Ограничение `Game_venue_no_overlap` (запрет пересечения игр на одной площадке) описано
только в SQL-миграции: Prisma не умеет выражать `EXCLUDE` в `schema.prisma`.

> База, созданная раньше через `prisma db push`, не примет `migrate deploy` (ошибка P3005).
> Для локальной базы проще всего пересоздать её; если данные нужны — пометьте первую миграцию
> применённой: `npx prisma migrate resolve --applied 20261117000000_init`, затем `npm run db:deploy`.

## Tests

```powershell
npm test
```

Unit-тесты на `node:test` + `tsx`: бронирования, подсчёт мест (организатор занимает одно место),
проверка времени игры и маппинг ошибок Prisma.

## Security

- `/api/auth/login` — не больше 10 попыток в минуту с одного IP, `/api/auth/register` — 5 за 10 минут.
- `helmet` выставляет защитные HTTP-заголовки.
- CORS разрешён только для адресов из `CORS_ORIGINS` (через запятую,
  по умолчанию `http://localhost:8081,http://localhost:19006` — Expo Web). Нативному приложению CORS не нужен.

## 4. Run

```powershell
npm run start:dev
```

Health check: `http://localhost:3000/api`

## Demo accounts

- `player@squadgo.local` / `Password123!`
- `landlord@squadgo.local` / `Password123!`

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET/PATCH /api/users/me`
- `GET/POST /api/venues`
- `GET/PATCH/DELETE /api/venues/:id`
- `GET/POST /api/games` (`GET` поддерживает `sport`, `city`, `district`, `level`, `limit` ≤ 100, `offset`)
- `GET/PATCH/DELETE /api/games/:id`

`GET /api/games` и `GET /api/games/:id` публичные, но с токеном возвращают
`isBooked`, `isOrganizer` и `favorite` для текущего пользователя. `seatsTaken` включает организатора.
- `GET /api/games/organized/me`
- `POST/DELETE /api/bookings/:gameId`
- `GET /api/bookings/me/games`
- `GET /api/favorites`
- `POST/DELETE /api/favorites/:gameId`

Protected endpoints require `Authorization: Bearer <JWT>`.
