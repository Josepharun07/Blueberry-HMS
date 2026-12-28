import { Body, Controller, Get, Headers, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import {
  accountBookingSchema,
  accountBookingUpdateSchema,
  accountCancelSchema,
  accountProfileSchema,
  publicLookupSchema,
} from '../../common/validation/schemas';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AccountService, type AccountBookingInput, type AccountBookingUpdate } from './account.service';
import { CurrentGuest, GuestAccountGuard, type GuestSession } from './guest-account.guard';

type Ref = { confirmationNumber: string };

/** @Public() skips the staff session guards. GuestAccountGuard then requires a Supabase token. */
@ApiTags('Guest account')
@ApiBearerAuth()
@Public()
@UseGuards(GuestAccountGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@Controller('account')
export class AccountController {
  constructor(private readonly accounts: AccountService) {}

  @Get('me')
  me(@CurrentGuest() guest: GuestSession) {
    return this.accounts.profile(guest.account);
  }

  @Patch('me')
  updateMe(
    @CurrentGuest() guest: GuestSession,
    @Body(new ZodValidationPipe(accountProfileSchema)) body: { firstName: string; lastName: string; phone: string },
  ) {
    return this.accounts.updateProfile(guest.account, body);
  }

  @Get('bookings')
  list(@CurrentGuest() guest: GuestSession) {
    return this.accounts.listBookings(guest.account);
  }

  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('bookings')
  create(
    @CurrentGuest() guest: GuestSession,
    @Body(new ZodValidationPipe(accountBookingSchema)) body: AccountBookingInput,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.accounts.createBooking(guest.account, body, idempotencyKey);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('bookings/claim')
  claim(
    @CurrentGuest() guest: GuestSession,
    @Body(new ZodValidationPipe(publicLookupSchema)) body: Ref,
  ) {
    return this.accounts.claimBooking(guest.account, guest.identity, body.confirmationNumber);
  }

  @Get('bookings/:confirmationNumber')
  read(@CurrentGuest() guest: GuestSession, @Param(new ZodValidationPipe(publicLookupSchema)) ref: Ref) {
    return this.accounts.readBooking(guest.account, ref.confirmationNumber);
  }

  @Patch('bookings/:confirmationNumber')
  update(
    @CurrentGuest() guest: GuestSession,
    @Param(new ZodValidationPipe(publicLookupSchema)) ref: Ref,
    @Body(new ZodValidationPipe(accountBookingUpdateSchema)) body: AccountBookingUpdate,
  ) {
    return this.accounts.updateBooking(guest.account, ref.confirmationNumber, body);
  }

  @Post('bookings/:confirmationNumber/cancel')
  cancel(
    @CurrentGuest() guest: GuestSession,
    @Param(new ZodValidationPipe(publicLookupSchema)) ref: Ref,
    @Body(new ZodValidationPipe(accountCancelSchema)) body: { reason?: string },
  ) {
    return this.accounts.cancelBooking(guest.account, ref.confirmationNumber, body.reason);
  }
}
