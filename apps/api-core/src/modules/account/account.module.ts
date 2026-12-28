import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingsModule } from '../bookings/bookings.module';
import { Booking } from '../bookings/entities/booking.entity';
import { PublicModule } from '../public/public.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { GuestAccount } from './entities/guest-account.entity';
import { GuestAccountEvent } from './entities/guest-account-event.entity';
import { GuestAccountGuard } from './guest-account.guard';

@Module({
  imports: [TypeOrmModule.forFeature([GuestAccount, GuestAccountEvent, Booking]), BookingsModule, PublicModule],
  controllers: [AccountController],
  providers: [AccountService, GuestAccountGuard],
})
export class AccountModule {}
