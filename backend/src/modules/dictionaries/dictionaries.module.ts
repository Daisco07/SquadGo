import { Controller, Get, Module } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';

/** Справочники городов, районов и видов спорта на русском и казахском (NFR-06). */
@Controller('dictionaries')
export class DictionariesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async all() {
    const [districts, sports] = await Promise.all([
      this.prisma.district.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.sport.findMany({ orderBy: { id: 'asc' } }),
    ]);
    // Города собираются из районов в порядке их появления в справочнике (первым — Алматы).
    const cities = new Map<string, { key: string; nameRu: string; nameKk: string }>();
    for (const d of districts) if (!cities.has(d.cityRu)) cities.set(d.cityRu, { key: d.cityRu, nameRu: d.cityRu, nameKk: d.cityKk });
    return { cities: [...cities.values()], districts, sports };
  }
}

@Module({ controllers: [DictionariesController] })
export class DictionariesModule {}
