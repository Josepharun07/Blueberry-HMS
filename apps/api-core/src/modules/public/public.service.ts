import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nightsBetween } from '../../common/money/money';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { BookingsService } from '../bookings/bookings.service';
import { Guest } from '../guests/entities/guest.entity';
import { Property } from '../property/entities/property.entity';
import { Room, RoomStatus, RoomType } from '../rooms/entities/room.entity';
import { UserRole } from '../../common/enums/user-role.enum';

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
    const rooms = await this.rooms.find({ where: { isActive: true, propertyId: property.id } });
    const available: Array<{
      roomId: string;
      roomNumber: string;
      type: RoomType;
      nightlyRate: string;
      maxOccupancy: number;
      viewType: string;
      description: string;
    }> = [];
    for (const room of rooms) {
      if (input.roomType && room.type !== input.roomType) continue;
      if (room.maxOccupancy < input.guests) continue;
      if (room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE) continue;
      const conflict = await this.bookings
        .createQueryBuilder('booking')
        .where('booking.roomId = :roomId', { roomId: room.id })
        .andWhere('booking.status NOT IN (:...closed)', {
          closed: [BookingStatus.CANCELLED, BookingStatus.NO_SHOW],
        })
        .andWhere('booking.checkInDate < :checkOut', { checkOut: input.checkOutDate })
        .andWhere('booking.checkOutDate > :checkIn', { checkIn: input.checkInDate })
        .getCount();
      if (conflict === 0) {
        available.push({
          roomId: room.id,
          roomNumber: room.roomNumber,
          type: room.type,
          nightlyRate: room.basePrice,
          maxOccupancy: room.maxOccupancy,
          viewType: room.viewType,
          description: room.description,
        });
      }
    }
    return { checkInDate: input.checkInDate, checkOutDate: input.checkOutDate, rooms: available };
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
  ) {
    if (!idempotencyKey || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
      throw new BadRequestException('Idempotency-Key header must be a UUID');
    }

    const existing = await this.bookings.findOne({
      where: { publicIdempotencyKey: idempotencyKey },
    });
    if (existing) {
      return this.publicReceipt(existing);
    }

    const property = await this.activeProperty();
    const room = await this.rooms.findOne({ where: { id: input.roomId } });
    if (!room || room.propertyId !== property.id) {
      throw new NotFoundException('Room not found');
    }

    let guest = await this.guests.findOne({
      where: { email: input.email.toLowerCase(), propertyId: property.id },
    });
    if (!guest) {
      guest = await this.guests.save(
        this.guests.create({
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email.toLowerCase(),
          phone: input.phone,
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
          specialRequests: input.specialRequests,
          bookingSource: 'website',
        },
        { id: guest.id, role: UserRole.FRONT_DESK, propertyId: property.id },
        { publicIdempotencyKey: idempotencyKey },
      );
      return this.publicReceipt(booking);
    } catch (error) {
      const replay = await this.bookings.findOne({ where: { publicIdempotencyKey: idempotencyKey } });
      if (replay) {
        return this.publicReceipt(replay);
      }
      throw error;
    }
  }

  private async activeProperty(): Promise<Property> {
    const property = await this.properties.findOne({
      where: { isActive: true },
      order: { createdAt: 'ASC' },
    });
    if (!property) {
      throw new NotFoundException('Property is not configured');
    }
    return property;
  }

  private publicReceipt(booking: Booking) {
    return {
      confirmationNumber: booking.confirmationNumber,
      status: booking.status,
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      totalAmount: booking.totalAmount,
      currency: 'INR',
    };
  }
}
