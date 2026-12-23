import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StaffNotification } from '../notifications/entities/staff-notification.entity';
import { OutboxEvent } from './entities/outbox-event.entity';
import { OutboxService } from './outbox.service';

@Module({
  imports: [TypeOrmModule.forFeature([OutboxEvent, StaffNotification])],
  providers: [OutboxService],
  exports: [OutboxService],
})
export class OutboxModule {}
