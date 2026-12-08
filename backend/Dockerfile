# --- build: все зависимости, генерация Prisma Client и сборка ---
# Этот же этап используется сервисом backend-init (нужны prisma CLI и tsx для миграций и сида).
FROM node:24-bookworm-slim AS build

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY prisma.config.ts ./
COPY nest-cli.json ./
COPY tsconfig.json ./
COPY tsconfig.build.json ./
COPY src ./src

RUN npm run db:generate \
    && npm run build

# --- runtime: только production-зависимости и собранный код ---
FROM node:24-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist

RUN mkdir -p /app/uploads/avatars && chown -R node:node /app/uploads

USER node
EXPOSE 3000

CMD ["node", "dist/main.js"]
