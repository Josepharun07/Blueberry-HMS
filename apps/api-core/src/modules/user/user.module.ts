import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { User } from './entities/user.entity';
import { StaffInvite } from './entities/staff-invite.entity';
import { StaffInviteService } from './staff-invite.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, StaffInvite])],
  controllers: [UserController],
  providers: [UserService, StaffInviteService],
  exports: [UserService, StaffInviteService, TypeOrmModule],
})
export class UserModule {}
