import { Injectable } from '@nestjs/common';
import { completionTimestamp, isProfileComplete } from '../../common/profile-completion.js';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';
import { fail } from '../../common/errors.js';
import { presentMe, presentPublicUser } from '../../common/presenters.js';
import { PrismaService } from '../../database/prisma.service.js';

export class UpdateMeDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(50) name?: string;
  @IsOptional() @IsString() @MaxLength(80) surname?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(100) district?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ArrayUnique()
  @IsString({ each: true }) @MaxLength(40, { each: true })
  sports?: string[];
  @IsOptional() @IsIn(['BEGINNER', 'AMATEUR', 'ADVANCED', 'PRO']) level?: string;
  @IsOptional() @IsString() @MaxLength(300) bio?: string;

  /** Язык интерфейса ru или kk (NFR-06): переключатель в настройках профиля. */
  @IsOptional() @IsIn(['ru', 'kk']) language?: 'ru' | 'kk';
}

export class ChangeRoleDto {
  @IsIn(['PLAYER', 'LANDLORD']) role: 'PLAYER' | 'LANDLORD';
}

export class DeviceDto {
  @IsString() @Length(10, 255) pushToken: string;
  @IsIn(['ios', 'android']) platform: 'ios' | 'android';
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Средний рейтинг считается при чтении, а не хранится (неделя 8). */
  async ratingOf(userId: number) {
    const agg = await this.prisma.rating.aggregate({ where: { ratedId: userId }, _avg: { score: true } });
    return agg._avg.score === null ? null : Math.round(agg._avg.score * 10) / 10;
  }

  async ratingsOf(userIds: number[]) {
    if (!userIds.length) return new Map<number, number>();
    const rows = await this.prisma.rating.groupBy({ by: ['ratedId'], where: { ratedId: { in: userIds } }, _avg: { score: true } });
    return new Map(rows.map((r) => [r.ratedId, Math.round((r._avg.score ?? 0) * 10) / 10]));
  }

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) fail(404, 'NOT_FOUND', 'Пользователь не найден');
    const [rating, gamesPlayed, cards] = await Promise.all([
      this.ratingOf(userId),
      this.prisma.booking.count({ where: { playerId: userId, status: 'PAID', game: { status: 'COMPLETED' } } }),
      this.prisma.paymentCard.count({ where: { userId, isActive: true } }),
    ]);
    return presentMe(user, { rating, gamesPlayed, hasCard: cards > 0 });
  }

  async publicProfile(userId: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, photoUrl: true, noShowCount: true, role: true } });
    if (!user) fail(404, 'NOT_FOUND', 'Пользователь не найден');
    const [rating, gamesPlayed] = await Promise.all([
      this.ratingOf(userId),
      this.prisma.booking.count({ where: { playerId: userId, status: 'PAID', game: { status: 'COMPLETED' } } }),
    ]);
    return { ...presentPublicUser(user, rating), role: user.role, noShowCount: user.noShowCount, gamesPlayed };
  }

  async update(userId: number, dto: UpdateMeDto) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) fail(404, 'NOT_FOUND', 'Пользователь не найден');

    const name = dto.name?.trim() ?? existing.name;
    const city = dto.city === undefined ? existing.city : dto.city.trim() || null;
    const district = dto.district === undefined ? existing.district : dto.district.trim() || null;
    const sports = dto.sports ?? existing.sports;
    const level = dto.level === undefined ? existing.level : dto.level;

    const complete = isProfileComplete({
      role: existing.role,
      name,
      city,
      district,
      sports,
      level,
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        name,
        surname: dto.surname?.trim(),
        city,
        district,
        sports,
        level,
        bio: dto.bio?.trim(),
        language: dto.language,
        profileCompletedAt: completionTimestamp(existing.profileCompletedAt, complete),
      },
    });

    return this.me(userId);
  }

  /** Смена роли игрок ↔ арендодатель без удаления принадлежащих площадок. */
  async changeRole(userId: number, role: 'PLAYER' | 'LANDLORD') {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) fail(404, 'NOT_FOUND', 'Пользователь не найден');
    if (user.role === 'ADMIN') fail(403, 'FORBIDDEN_ROLE', 'Роль администратора не меняется');
    const complete = isProfileComplete({
      role,
      name: user.name,
      city: user.city,
      district: user.district,
      sports: user.sports,
      level: user.level,
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        role,
        profileCompletedAt: completionTimestamp(
          user.profileCompletedAt,
          complete,
        ),
      },
    });

    return this.me(userId);
  }

  /** Регистрация устройства для push (DeviceToken, FR-25). Токен уникален: устройство переходит к новому владельцу. */
  async registerDevice(userId: number, dto: DeviceDto) {
    await this.prisma.deviceToken.upsert({
      where: { pushToken: dto.pushToken },
      update: { userId, platform: dto.platform },
      create: { userId, pushToken: dto.pushToken, platform: dto.platform },
    });
    return { success: true };
  }
}
