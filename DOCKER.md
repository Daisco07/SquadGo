# SquadGo Docker

The recommended local setup is:

- `postgres` — PostgreSQL 17 container
- `backend-init` — one-shot Prisma schema sync + seed
- `backend` — NestJS API container
- `mobile` — Expo runs on the host computer (not inside Docker), so Expo Go on a physical phone can connect to Metro normally.

## Requirements

- Docker Desktop with Docker Compose
- Node.js/npm for the Expo mobile app

## 1. Start backend and database

From the project root:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

The API will be available on the computer at:

```text
http://localhost:3000/api
```

Every startup of `backend-init` runs `prisma migrate deploy` (applies new migrations from `backend/prisma/migrations`) and the demo seed.

> If your Docker database was created earlier with `prisma db push`, `migrate deploy` fails with P3005.
> Recreate the local volume (`docker compose down -v` — this DELETES local DB data) or baseline it — see `backend/README.md`.

Demo users:

```text
player@squadgo.local / Password123!
landlord@squadgo.local / Password123!
```

## 2. Connect Expo Go on a physical phone

Find the computer's LAN IPv4 address:

```powershell
ipconfig
```

Create `mobile/.env` from its template and use the computer IP, not localhost:

```powershell
cd mobile
Copy-Item .env.example .env
```

Example:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.105:3000/api
```

Then:

```powershell
npm install
npx expo start --clear
```

The phone and computer must be on the same Wi-Fi network. Test `http://<PC-IP>:3000/api` in the phone browser first.

## Useful commands

```powershell
# Start in background
docker compose up -d --build

# Status
docker compose ps

# Backend logs
docker compose logs -f backend

# PostgreSQL logs
docker compose logs -f postgres

# Stop containers
docker compose down

# Stop and delete database volume (DESTROYS local DB data)
docker compose down -v

# Rebuild backend after code changes
docker compose up -d --build backend-init backend
```

## Database connection from pgAdmin on the host

```text
Host: localhost
Port: 5433
Database: squadgo
Username: squadgo
Password: squadgo_dev_password
```

The Docker database is exposed on host port `5433` by default to avoid conflicting with an existing local PostgreSQL on `5432`. Change it in root `.env` if desired.
