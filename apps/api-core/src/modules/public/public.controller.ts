import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import {
  publicAvailabilitySchema,
  publicBookingSchema,
  publicLookupSchema,
  publicQuoteSchema,
} from '../../common/validation/schemas';
import { PublicBookingService } from './public.service';
import { SiteService } from '../site/site.service';
import { RoomType } from '../rooms/entities/room.entity';

@Public()
@Controller('public')
export class PublicController {
  constructor(
    private readonly publicBooking: PublicBookingService,
    private readonly site: SiteService,
  ) {}

  @Get('site')
  sitePage() {
    return this.site.readPublished();
  }

  @Get('property')
  property() {
    return this.publicBooking.propertyCard();
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('availability')
  availability(@Body(new ZodValidationPipe(publicAvailabilitySchema)) body: {
    checkInDate: string;
    checkOutDate: string;
    guests: number;
    roomType?: 'STANDARD' | 'DELUXE' | 'SUITE' | 'FAMILY' | 'PRESIDENTIAL';
  }) {
    return this.publicBooking.availability({
      ...body,
      roomType: body.roomType as RoomType | undefined,
    });
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('quotes')
  quote(@Body(new ZodValidationPipe(publicQuoteSchema)) body: {
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
    numberOfGuests: number;
  }) {
    return this.publicBooking.quote(body);
  }

  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('bookings')
  book(
    @Body(new ZodValidationPipe(publicBookingSchema)) body: {
      roomId: string;
      checkInDate: string;
      checkOutDate: string;
      numberOfGuests: number;
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      specialRequests?: string;
    },
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.publicBooking.book(body, idempotencyKey);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('bookings/:confirmationNumber')
  lookup(@Param(new ZodValidationPipe(publicLookupSchema)) params: { confirmationNumber: string }) {
    return this.publicBooking.lookup(params.confirmationNumber);
  }
}
