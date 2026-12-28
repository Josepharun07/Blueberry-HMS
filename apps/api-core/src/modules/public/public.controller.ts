import { Body, Controller, Get, Headers, Param, Post, Req } from '@nestjs/common';
import { SupabaseAuthService } from '../../common/supabase/supabase-auth.service';
import { RateLimitService } from '../../common/guards/rate-limit.service';
import { clientIpOf, type GatewayRequest } from '../../common/guards/public-gateway';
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
    private readonly supabase: SupabaseAuthService,
    private readonly limits: RateLimitService,
  ) {}

  @Get('auth-config')
  authConfig() {
    return this.supabase.publicConfig();
  }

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
  async book(
    @Req() req: GatewayRequest,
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
    await this.limits.consume('public-booking-ip', clientIpOf(req), 10, 3600);
    await this.limits.consume('public-booking-email', body.email.toLowerCase(), 5, 3600);
    return this.publicBooking.book(body, idempotencyKey);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('bookings/:confirmationNumber')
  async lookup(
    @Req() req: GatewayRequest,
    @Param(new ZodValidationPipe(publicLookupSchema)) params: { confirmationNumber: string },
  ) {
    await this.limits.consume('public-lookup', clientIpOf(req), 60, 3600);
    return this.publicBooking.lookup(params.confirmationNumber);
  }
}
