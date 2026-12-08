import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { AvatarController } from './avatar.controller.js';
import { AvatarStorageService } from './avatar-storage.service.js';
import { UsersService } from './users.service.js';

@Module({
  controllers: [UsersController, AvatarController],
  providers: [UsersService, AvatarStorageService],
  exports: [UsersService],
})
export class UsersModule {}
