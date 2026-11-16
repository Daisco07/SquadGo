import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { CreateVenueDto } from './dto/create-venue.dto.js';
import { UpdateVenueDto } from './dto/update-venue.dto.js';

@Injectable()
export class VenuesService {
  constructor(private readonly prisma: PrismaService) {}

  list(city?: string, district?: string) {
    return this.prisma.venue.findMany({
      where: {
        ...(city ? { city: { equals: city, mode: 'insensitive' } } : {}),
        ...(district ? { district: { equals: district, mode: 'insensitive' } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        owner: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });
  }

  async get(id: string) {
    const venue = await this.prisma.venue.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    if (!venue) {
      throw new NotFoundException('Venue not found');
    }

    return venue;
  }

  async create(userId: string, dto: CreateVenueDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.role !== 'LANDLORD') {
      throw new ForbiddenException('Only landlords can create venues');
    }

    return this.prisma.venue.create({
      data: {
        ownerId: userId,
        name: dto.name.trim(),
        city: dto.city.trim(),
        district: dto.district.trim(),
        address: dto.address.trim(),
        description: dto.description?.trim(),
        pricePerHour: dto.pricePerHour,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateVenueDto) {
    await this.assertOwner(userId, id);
    return this.prisma.venue.update({
      where: { id },
      data: {
        ...dto,
        name: dto.name?.trim(),
        city: dto.city?.trim(),
        district: dto.district?.trim(),
        address: dto.address?.trim(),
        description: dto.description?.trim(),
      },
    });
  }

  async remove(userId: string, id: string) {
    await this.assertOwner(userId, id);

    const gamesCount = await this.prisma.game.count({ where: { venueId: id } });
    if (gamesCount > 0) {
      throw new ConflictException('Venue has games and cannot be deleted');
    }

    await this.prisma.venue.delete({ where: { id } });
    return { success: true };
  }

  private async assertOwner(userId: string, venueId: string) {
    const venue = await this.prisma.venue.findUnique({ where: { id: venueId } });
    if (!venue) throw new NotFoundException('Venue not found');
    if (venue.ownerId !== userId) throw new ForbiddenException('You do not own this venue');
    return venue;
  }
}
