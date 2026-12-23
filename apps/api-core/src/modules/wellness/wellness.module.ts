import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { FolioModule } from '../folio/folio.module';
import { Guest } from '../guests/entities/guest.entity';
import { ActivityBooking } from './entities/activity-booking.entity';
import { ActivitySession } from './entities/activity-session.entity';
import { BookingPackage } from './entities/booking-package.entity';
import { PackageInclusion } from './entities/package-inclusion.entity';
import { PackageRedemption } from './entities/package-redemption.entity';
import { SpaAppointment } from './entities/spa-appointment.entity';
import { SpaResource } from './entities/spa-resource.entity';
import { SpaService } from './entities/spa-service.entity';
import { StayPackage } from './entities/stay-package.entity';
import { WellnessController } from './wellness.controller';
import { WellnessService } from './wellness.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SpaResource,
      SpaService,
      SpaAppointment,
      ActivitySession,
      ActivityBooking,
      StayPackage,
      PackageInclusion,
      BookingPackage,
      PackageRedemption,
      Booking,
      Guest,
    ]),
    FolioModule,
  ],
  controllers: [WellnessController],
  providers: [WellnessService],
})
export class WellnessModule {}
