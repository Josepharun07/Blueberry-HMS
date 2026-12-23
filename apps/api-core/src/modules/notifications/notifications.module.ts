import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StaffNotification } from './entities/staff-notification.entity';
import { NotificationsController } from './notifications.controller';

@Module({
  imports: [TypeOrmModule.forFeature([StaffNotification])],
  controllers: [NotificationsController],
})
export class NotificationsModule {}
