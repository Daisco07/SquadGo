import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  city: true,
  district: true,
  bio: true,
  avatarUrl: true,
  level: true,
  sports: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: userSelect,
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async update(id: string, dto: UpdateProfileDto) {
    const user = await this.getById(id);

    // Роль выбирается при онбординге и может меняться, но арендодатель
    // с действующими площадками не может стать игроком — площадки останутся без владельца-арендодателя.
    if (dto.role && dto.role !== user.role && user.role === 'LANDLORD') {
      const venuesCount = await this.prisma.venue.count({ where: { ownerId: id } });
      if (venuesCount > 0) {
        throw new ForbiddenException('Remove your venues before switching to the player role');
      }
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        ...dto,
        firstName: dto.firstName?.trim(),
        lastName: dto.lastName?.trim(),
        city: dto.city?.trim(),
        district: dto.district?.trim(),
        bio: dto.bio?.trim(),
      },
      select: userSelect,
    });
  }
}
