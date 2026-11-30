import { Prisma } from '../generated/prisma/client.js';

/** Деньги — DECIMAL(10,2) (неделя 8). Наружу отдаём числом с двумя знаками. */
export const money = (v: Prisma.Decimal | number | string) => Number(new Prisma.Decimal(v).toFixed(2));
export const dec = (v: number | string | Prisma.Decimal) => new Prisma.Decimal(v);
