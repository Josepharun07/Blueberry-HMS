import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nightsBetween } from '../../common/money/money';
import { Booking } from '../bookings/entities/booking.entity';
import { BookingsService } from '../bookings/bookings.service';
import { Guest } from '../guests/entities/guest.entity';
import { Property } from '../property/entities/property.entity';
import { Room, RoomType } from '../rooms/entities/room.entity';
import { UserRole } from '../../common/enums/user-role.enum';
import {
  cleanOptionalGuestText,
  cleanPublicName,
  cleanPublicPhone,
} from '../../common/validation/guest-text';

@Injectable()
export class PublicBookingService {
  constructor(
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(Guest) private readonly guests: Repository<Guest>,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    @InjectRepository(Property) private readonly properties: Repository<Property>,
    private readonly bookingsService: BookingsService,
  ) {}

  async propertyCard() {
    const property = await this.activeProperty();
    const rooms = await this.rooms.find({ where: { isActive: true, propertyId: property.id } });
    const types = new Map<string, { type: string; fromRate: string; rooms: number; maxOccupancy: number }>();
    for (const room of rooms) {
      const current = types.get(room.type);
      if (!current) {
        types.set(room.type, {
          type: room.type,
          fromRate: room.basePrice,
          rooms: 1,
          maxOccupancy: room.maxOccupancy,
        });
      } else {
        current.rooms += 1;
        if (Number(room.basePrice) < Number(current.fromRate)) {
          current.fromRate = room.basePrice;
        }
        current.maxOccupancy = Math.max(current.maxOccupancy, room.maxOccupancy);
      }
    }
    return {
      name: property.name,
      city: property.city,
      tagline: property.tagline,
      roomTypes: [...types.values()],
    };
  }

  async availability(input: {
    checkInDate: string;
    checkOutDate: string;
    guests: number;
    roomType?: RoomType;
  }) {
    try {
      nightsBetween(input.checkInDate, input.checkOutDate);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Invalid dates');
    }

    const property = await this.activeProperty();
    const result = await this.bookingsService.searchAvailability(input, property.id);
    return {
      checkInDate: result.checkInDate,
      checkOutDate: result.checkOutDate,
      rooms: result.rooms.map((room) => ({
        roomId: room.roomId,
        roomNumber: room.roomNumber,
        type: room.type,
        nightlyRate: room.nightlyRate,
        maxOccupancy: room.maxOccupancy,
        viewType: room.viewType,
        description: room.description,
      })),
    };
  }

  async quote(input: {
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
    numberOfGuests: number;
  }) {
    const property = await this.activeProperty();
    const quote = await this.bookingsService.quoteRoom(input, {
      id: property.id,
      role: UserRole.FRONT_DESK,
      propertyId: property.id,
    });
    return {
      roomId: quote.roomId,
      checkInDate: input.checkInDate,
      checkOutDate: input.checkOutDate,
      numberOfGuests: input.numberOfGuests,
      nights: quote.nights,
      nightlyRate: quote.nightlyRate,
      taxAmount: quote.taxAmount,
      discountAmount: quote.discountAmount,
      totalAmount: quote.totalAmount,
      currency: quote.currency,
    };
  }

  async book(
    input: {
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
    idempotencyKey: string | undefined,
    guestAccountId?: string,
  ) {
    if (!idempotencyKey || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
      throw new BadRequestException('Idempotency-Key header must be a UUID');
    }

    const existing = await this.bookings.findOne({
      where: { publicIdempotencyKey: idempotencyKey },
      relations: ['room'],
    });
    if (existing) {
      return this.replay(existing, guestAccountId);
    }

    const property = await this.activeProperty();
    const room = await this.rooms.findOne({ where: { id: input.roomId } });
    if (!room || room.propertyId !== property.id) {
      throw new NotFoundException('Room not found');
    }

    const firstName = cleanPublicName(input.firstName);
    const lastName = cleanPublicName(input.lastName);
    const phone = cleanPublicPhone(input.phone);
    const email = input.email.toLowerCase().trim();
    const specialRequests = cleanOptionalGuestText(input.specialRequests, 1000, 'Special requests');

    let guest = await this.guests.findOne({
      where: { email, propertyId: property.id },
    });
    if (!guest) {
      guest = await this.guests.save(
        this.guests.create({
          firstName,
          lastName,
          email,
          phone,
          propertyId: property.id,
        }),
      );
    }

    try {
      const booking = await this.bookingsService.create(
        {
          guestId: guest.id,
          roomId: input.roomId,
          checkInDate: input.checkInDate,
          checkOutDate: input.checkOutDate,
          numberOfGuests: input.numberOfGuests,
          specialRequests,
          bookingSource: 'website',
        },
        { id: guest.id, role: UserRole.FRONT_DESK, propertyId: property.id },
        { publicIdempotencyKey: idempotencyKey, holdForDesk: true, guestAccountId },
      );
      const saved = await this.bookings.findOne({ where: { id: booking.id }, relations: ['room'] });
      return this.publicReceipt(saved ?? booking);
    } catch (error) {
      const replay = await this.bookings.findOne({
        where: { publicIdempotencyKey: idempotencyKey },
        relations: ['room'],
      });
      if (replay) {
        return this.replay(replay, guestAccountId);
      }
      throw error;
    }
  }

  async lookup(confirmationNumber: string) {
    const property = await this.activeProperty();
    const booking = await this.bookings.findOne({
      where: {
        confirmationNumber: confirmationNumber.trim().toUpperCase(),
        propertyId: property.id,
      },
      relations: ['room'],
    });
    if (!booking || booking.bookingSource !== 'website') {
      throw new NotFoundException('Reservation request not found');
    }
    return this.publicReceipt(booking);
  }

  private replay(booking: Booking, guestAccountId?: string) {
    if ((booking.guestAccountId ?? undefined) !== guestAccountId) {
      throw new ConflictException('Start a new reservation request');
    }
    return this.publicReceipt(booking);
  }

  async activeProperty(): Promise<Property> {
    const property = await this.properties.findOne({
      where: { isActive: true },
      order: { createdAt: 'ASC' },
    });
    if (!property) {
      throw new NotFoundException('Property is not configured');
    }
    return property;
  }

  publicReceipt(booking: Booking) {
    return {
      confirmationNumber: booking.confirmationNumber,
      status: booking.status,
      checkInDate: this.asCalendarDate(booking.checkInDate),
      checkOutDate: this.asCalendarDate(booking.checkOutDate),
      numberOfNights: booking.numberOfNights,
      numberOfGuests: booking.numberOfGuests,
      roomType: booking.room?.type ?? null,
      totalAmount: booking.totalAmount,
      currency: 'INR',
      holdExpiresAt: booking.holdExpiresAt,
    };
  }

  asCalendarDate(value: Date | string): string {
    if (typeof value === 'string') {
      return value.slice(0, 10);
    }
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, '0');
    const day = String(value.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
