import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingsService } from './bookings.service';
import { BookingsController } from './bookings.controller';
import { LedgerService } from './ledger.service';
import { Booking } from './entities/booking.entity';
import { Payment } from './entities/payment.entity';
import { Guest } from '../guests/entities/guest.entity';
import { Room } from '../rooms/entities/room.entity';
import { Property } from '../property/entities/property.entity';
import { FolioModule } from '../folio/folio.module';
import { OutboxModule } from '../outbox/outbox.module';
import { LocksModule } from '../locks/locks.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Booking, Payment, Guest, Room, Property]),
    FolioModule,
    OutboxModule,
    LocksModule,
  ],
  controllers: [BookingsController],
  providers: [BookingsService, LedgerService],
  exports: [BookingsService, LedgerService],
})
export class BookingsModule {}
