import { Injectable, NotFoundException } from '@nestjs/common';
import { gameIncludeFor, toGameDto } from '../../common/games/game.presenter.js';
import { PrismaService } from '../../database/prisma.service.js';

@Injectable()
export class FavoritesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const favorites = await this.prisma.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        game: { include: gameIncludeFor(userId) },
      },
    });

    return favorites.map(({ game }) => toGameDto(game, userId));
  }

  async add(userId: string, gameId: string) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game) throw new NotFoundException('Game not found');

    await this.prisma.favorite.upsert({
      where: { gameId_userId: { gameId, userId } },
      create: { gameId, userId },
      update: {},
    });

    return { success: true };
  }

  async remove(userId: string, gameId: string) {
    await this.prisma.favorite.deleteMany({ where: { gameId, userId } });
    return { success: true };
  }
}
