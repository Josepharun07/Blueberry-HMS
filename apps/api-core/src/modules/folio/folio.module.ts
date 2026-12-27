import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Folio } from './entities/folio.entity';
import { FolioLine } from './entities/folio-line.entity';
import { FolioService } from './folio.service';
import { FolioController } from './folio.controller';
import { Property } from '../property/entities/property.entity';
import { Booking } from '../bookings/entities/booking.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Folio, FolioLine, Property, Booking])],
  controllers: [FolioController],
  providers: [FolioService],
  exports: [FolioService],
})
export class FolioModule {}
