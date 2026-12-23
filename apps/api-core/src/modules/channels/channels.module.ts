import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingsModule } from '../bookings/bookings.module';
import { Guest } from '../guests/entities/guest.entity';
import { Property } from '../property/entities/property.entity';
import { User } from '../user/entities/user.entity';
import { ChannelsController } from './channels.controller';
import { ChannelsService } from './channels.service';
import { ChannelEvent } from './entities/channel-event.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([ChannelEvent, Property, Guest, User]),
    BookingsModule,
  ],
  controllers: [ChannelsController],
  providers: [ChannelsService],
})
export class ChannelsModule {}
