import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum';
import { RateLimitService } from '../../common/guards/rate-limit.service';
import { calendarDateInTimeZone } from '../../common/money/money';
import { SupabaseAuthService, type SupabaseIdentity } from '../../common/supabase/supabase-auth.service';
import { cleanOptionalGuestText, cleanPublicName, cleanPublicPhone } from '../../common/validation/guest-text';
import { BookingsService } from '../bookings/bookings.service';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { stayOccupiesInventory } from '../bookings/stay-inventory';
import { PublicBookingService } from '../public/public.service';
import { GuestAccount } from './entities/guest-account.entity';
import { GuestAccountEvent } from './entities/guest-account-event.entity';
import { guestBookingActions, MAX_OPEN_REQUESTS } from './guest-booking-policy';

export interface AccountBookingInput {
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfGuests: number;
  firstName: string;
  lastName: string;
  phone: string;
  specialRequests?: string;
}

export interface AccountBookingUpdate {
  checkInDate?: string;
  checkOutDate?: string;
  numberOfGuests?: number;
  specialRequests?: string;
}

@Injectable()
export class AccountService {
  constructor(
    @InjectRepository(GuestAccount) private readonly accounts: Repository<GuestAccount>,
    @InjectRepository(GuestAccountEvent) private readonly events: Repository<GuestAccountEvent>,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    private readonly bookingsService: BookingsService,
    private readonly publicBooking: PublicBookingService,
    private readonly supabase: SupabaseAuthService,
    private readonly limits: RateLimitService,
    private readonly config: ConfigService,
  ) {}

  async ensureAccount(identity: SupabaseIdentity): Promise<GuestAccount> {
    if (!identity.email) {
      throw new ForbiddenException('Your sign-in needs an email address');
    }
    let account = await this.accounts.findOne({ where: { supabaseUserId: identity.id } });
    if (!account) {
      await this.accounts
        .createQueryBuilder()
        .insert()
        .values({
          supabaseUserId: identity.id,
          email: identity.email,
          firstName: identity.firstName,
          lastName: identity.lastName,
          authProvider: identity.provider,
          lastSeenAt: new Date(),
        })
        .orIgnore()
        .execute();
      account = await this.accounts.findOneOrFail({ where: { supabaseUserId: identity.id } });
    }
    if (account.status !== 'ACTIVE') {
      throw new ForbiddenException('This account is paused. Contact the stay desk.');
    }
    const stale = !account.lastSeenAt || Date.now() - new Date(account.lastSeenAt).getTime() > 15 * 60_000;
    if (stale || account.email !== identity.email) {
      account.email = identity.email;
      account.lastSeenAt = new Date();
      await this.accounts.update(account.id, { email: account.email, lastSeenAt: account.lastSeenAt });
    }
    return account;
  }

  profile(account: GuestAccount) {
    return {
      id: account.id,
      email: account.email,
      firstName: account.firstName,
      lastName: account.lastName,
      phone: account.phone,
      authProvider: account.authProvider,
      createdAt: account.createdAt,
    };
  }

  async updateProfile(account: GuestAccount, input: { firstName: string; lastName: string; phone: string }) {
    await this.limits.consume('account-profile', account.id, 20, 3600);
    account.firstName = cleanPublicName(input.firstName);
    account.lastName = cleanPublicName(input.lastName);
    account.phone = input.phone ? cleanPublicPhone(input.phone) : '';
    await this.accounts.update(account.id, {
      firstName: account.firstName,
      lastName: account.lastName,
      phone: account.phone,
    });
    await this.record(account, 'PROFILE_UPDATED', null);
    return this.profile(account);
  }

  async listBookings(account: GuestAccount) {
    const property = await this.publicBooking.activeProperty();
    const rows = await this.bookings.find({
      where: { guestAccountId: account.id, propertyId: property.id },
      relations: ['room'],
      order: { checkInDate: 'DESC' },
      take: 100,
    });
    return rows.map((row) => this.view(row));
  }

  async readBooking(account: GuestAccount, confirmationNumber: string) {
    return this.view(await this.owned(account, confirmationNumber));
  }

  async createBooking(account: GuestAccount, input: AccountBookingInput, idempotencyKey: string | undefined) {
    if (idempotencyKey) {
      const replay = await this.bookings.findOne({
        where: { publicIdempotencyKey: idempotencyKey.slice(0, 64), guestAccountId: account.id },
        relations: ['room'],
      });
      if (replay) return this.view(replay);
    }
    this.assertFuture(input.checkInDate);
    await this.limits.consume('account-booking', account.id, 8, 3600);

    const property = await this.publicBooking.activeProperty();
    const pending = await this.bookings.find({
      where: { guestAccountId: account.id, propertyId: property.id, status: BookingStatus.PENDING },
    });
    if (pending.filter((row) => stayOccupiesInventory(row)).length >= MAX_OPEN_REQUESTS) {
      throw new ConflictException(`You already have ${MAX_OPEN_REQUESTS} requests waiting for the stay desk`);
    }

    const receipt = await this.publicBooking.book({ ...input, email: account.email }, idempotencyKey, account.id);
    const booking = await this.owned(account, receipt.confirmationNumber);
    if (!account.firstName || !account.lastName || !account.phone) {
      await this.accounts.update(account.id, {
        firstName: account.firstName || cleanPublicName(input.firstName),
        lastName: account.lastName || cleanPublicName(input.lastName),
        phone: account.phone || cleanPublicPhone(input.phone),
      });
    }
    await this.record(account, 'BOOKING_CREATED', booking.id);
    return this.view(booking);
  }

  async updateBooking(account: GuestAccount, confirmationNumber: string, input: AccountBookingUpdate) {
    await this.limits.consume('account-booking-change', account.id, 20, 3600);
    const booking = await this.owned(account, confirmationNumber);
    const changesStay = input.checkInDate !== undefined || input.checkOutDate !== undefined || input.numberOfGuests !== undefined;
    if (input.checkInDate !== undefined) this.assertFuture(input.checkInDate);

    await this.bookingsService.update(
      booking.id,
      {
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        numberOfGuests: input.numberOfGuests,
        specialRequests: input.specialRequests,
      },
      this.actor(booking),
      (locked) => {
        this.assertOwner(account, locked);
        const actions = this.actions(locked);
        if (changesStay && !actions.canChangeStay) {
          throw new ConflictException('Contact the stay desk to change the dates of this stay');
        }
        if (!actions.canEditRequests) {
          throw new ConflictException('This stay can no longer be changed online');
        }
      },
    );
    await this.record(account, 'BOOKING_UPDATED', booking.id, { fields: Object.keys(input) });
    return this.readBooking(account, confirmationNumber);
  }

  async cancelBooking(account: GuestAccount, confirmationNumber: string, reason?: string) {
    await this.limits.consume('account-booking-change', account.id, 20, 3600);
    const booking = await this.owned(account, confirmationNumber);
    const note = cleanOptionalGuestText(reason, 200, 'Reason');
    await this.bookingsService.cancel(booking.id, this.actor(booking), (locked) => {
      this.assertOwner(account, locked);
      if (!this.actions(locked).canCancel) {
        throw new ConflictException('Contact the stay desk to cancel this stay');
      }
    });
    await this.record(account, 'BOOKING_CANCELLED', booking.id, note ? { reason: note } : {});
    return this.readBooking(account, confirmationNumber);
  }

  /** Attaches an earlier website request made with the same confirmed email. */
  async claimBooking(account: GuestAccount, identity: SupabaseIdentity, confirmationNumber: string) {
    await this.limits.consume('account-claim', account.id, 10, 3600);
    const email = await this.supabase.confirmedEmail(identity);
    if (!email) throw new ForbiddenException('Confirm your email address first');
    const property = await this.publicBooking.activeProperty();
    const booking = await this.bookings.findOne({
      where: {
        confirmationNumber: confirmationNumber.trim().toUpperCase(),
        propertyId: property.id,
        bookingSource: 'website',
        guestAccountId: IsNull(),
      },
      relations: ['guest', 'room'],
    });
    if (!booking || booking.guest?.email?.toLowerCase() !== email) {
      throw new NotFoundException('No matching reservation request was found for your email');
    }
    const result = await this.bookings.update({ id: booking.id, guestAccountId: IsNull() }, { guestAccountId: account.id });
    if (!result.affected) {
      throw new NotFoundException('No matching reservation request was found for your email');
    }
    booking.guestAccountId = account.id;
    await this.record(account, 'BOOKING_CLAIMED', booking.id);
    return this.view(booking);
  }

  private async owned(account: GuestAccount, confirmationNumber: string): Promise<Booking> {
    const property = await this.publicBooking.activeProperty();
    const booking = await this.bookings.findOne({
      where: {
        confirmationNumber: confirmationNumber.trim().toUpperCase(),
        guestAccountId: account.id,
        propertyId: property.id,
      },
      relations: ['room'],
    });
    if (!booking) throw new NotFoundException('Reservation not found');
    return booking;
  }

  private assertOwner(account: GuestAccount, booking: Booking) {
    if (booking.guestAccountId !== account.id) throw new NotFoundException('Reservation not found');
  }

  private actor(booking: Booking) {
    return { id: booking.guestId, role: UserRole.GUEST, propertyId: booking.propertyId ?? undefined };
  }

  private today() {
    return calendarDateInTimeZone(this.config.getOrThrow<string>('PROPERTY_TIMEZONE'));
  }

  private assertFuture(date: string) {
    if (date < this.today()) throw new BadRequestException('Choose a check-in date from today onwards');
  }

  private actions(booking: Booking) {
    return guestBookingActions(
      {
        status: booking.status,
        holdExpiresAt: booking.holdExpiresAt,
        paidAmount: booking.paidAmount,
        discountAmount: booking.discountAmount,
        checkInDate: this.publicBooking.asCalendarDate(booking.checkInDate),
      },
      this.today(),
    );
  }

  private view(booking: Booking) {
    return {
      ...this.publicBooking.publicReceipt(booking),
      roomId: booking.roomId,
      nightlyRate: booking.roomRate,
      taxAmount: booking.taxAmount,
      paidAmount: booking.paidAmount,
      paymentStatus: booking.paymentStatus,
      maxOccupancy: booking.room?.maxOccupancy ?? null,
      specialRequests: booking.specialRequests ?? '',
      createdAt: booking.createdAt,
      ...this.actions(booking),
    };
  }

  private async record(account: GuestAccount, eventType: string, bookingId: string | null, details: Record<string, unknown> = {}) {
    await this.events.save(this.events.create({ guestAccountId: account.id, eventType, bookingId, details }));
  }
}
