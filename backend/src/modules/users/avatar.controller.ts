import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { fail } from '../../common/errors.js';
import { AvatarStorageService } from './avatar-storage.service.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class AvatarController {
  constructor(
    private readonly avatars: AvatarStorageService,
    private readonly users: UsersService,
  ) {}

  @Post('me/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  async upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file?.buffer) {
      fail(400, 'AVATAR_REQUIRED', 'Выберите фотографию');
    }

    await this.avatars.replace(user.id, file.buffer);
    return this.users.me(user.id);
  }

  @Delete('me/avatar')
  @UseGuards(JwtAuthGuard)
  async remove(@CurrentUser() user: AuthUser) {
    await this.avatars.remove(user.id);
    return this.users.me(user.id);
  }

  @Get('avatars/:filename')
  view(
    @Param('filename') filename: string,
    @Res() response: Response,
  ) {
    this.avatars.validateFilename(filename);

    response.setHeader('Content-Type', 'image/webp');
    response.setHeader(
      'Cache-Control',
      'public, max-age=31536000, immutable',
    );
    response.setHeader(
      'Cross-Origin-Resource-Policy',
      'cross-origin',
    );

    return response.sendFile(filename, {
      root: this.avatars.storagePath(),
      dotfiles: 'deny',
    });
  }
}
