# SquadGo

SquadGo is a mobile platform for finding sports games, filling teams, and splitting venue costs.

## Architecture

- Mobile: React Native + Expo + TypeScript
- Backend: NestJS
- Database: PostgreSQL
- ORM: Prisma
- Authentication: JWT + bcrypt
- Containers: Docker Compose for PostgreSQL + backend

## Docker quick start

```powershell
Copy-Item .env.example .env
docker compose up --build
```

API: `http://localhost:3000/api`

The mobile Expo app runs on the host computer. For a physical phone set `mobile/.env` to `http://<YOUR-PC-IP>:3000/api`.

See [DOCKER.md](./DOCKER.md) for full instructions.
