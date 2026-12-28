import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { BookingsModule } from '../bookings/bookings.module';
import { Guest } from '../guests/entities/guest.entity';
import { Property } from '../property/entities/property.entity';
import { Room } from '../rooms/entities/room.entity';
import { PublicController } from './public.controller';
import { PublicBookingService } from './public.service';
import { SiteModule } from '../site/site.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Room, Guest, Booking, Property]),
    BookingsModule,
    SiteModule,
  ],
  controllers: [PublicController],
  providers: [PublicBookingService],
  exports: [PublicBookingService],
})
export class PublicModule {}
