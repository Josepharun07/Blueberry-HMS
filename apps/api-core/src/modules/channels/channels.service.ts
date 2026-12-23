import { BadRequestException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum';
import { BookingsService } from '../bookings/bookings.service';
import { Guest } from '../guests/entities/guest.entity';
import { Property } from '../property/entities/property.entity';
import { User } from '../user/entities/user.entity';
import { verifyChannelSignature } from './channel-signature';
import { ChannelEvent } from './entities/channel-event.entity';

export interface ChannelBookingInput {
  externalId: string;
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfGuests: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

@Injectable()
export class ChannelsService {
  constructor(
    private readonly config: ConfigService,
    private readonly bookings: BookingsService,
    @InjectRepository(ChannelEvent) private readonly events: Repository<ChannelEvent>,
    @InjectRepository(Property) private readonly properties: Repository<Property>,
    @InjectRepository(Guest) private readonly guests: Repository<Guest>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  status() {
    const secret = this.secret();
    return {
      connector: 'signed-webhook',
      configured: Boolean(secret),
      liveOta: false,
      note: 'Direct booking stays on the guest site. A channel partner posts signed reservations to this webhook.',
    };
  }

  async ingest(input: {
    timestamp: string | undefined;
    signature: string | undefined;
    rawBody: string;
    payload: ChannelBookingInput;
  }) {
    const secret = this.secret();
    if (!secret) {
      throw new ServiceUnavailableException('Channel webhook is not configured');
    }
    if (!verifyChannelSignature({
      secret,
      timestamp: input.timestamp,
      signature: input.signature,
      rawBody: input.rawBody,
    })) {
      throw new UnauthorizedException('Channel signature was rejected');
    }

    const property = await this.properties.findOne({ where: { isActive: true } });
    if (!property) {
      throw new BadRequestException('Property is not configured');
    }
    const payloadHash = createHash('sha256').update(input.rawBody).digest('hex');
    const existing = await this.events.findOne({
      where: { propertyId: property.id, channel: 'ota', externalId: input.payload.externalId },
    });
    if (existing?.bookingId) {
      return { replayed: true, bookingId: existing.bookingId, externalId: existing.externalId };
    }
    if (existing && existing.payloadHash !== payloadHash) {
      throw new BadRequestException('This channel reservation was already received with a different body');
    }
    const pending = existing ?? await this.events.save(this.events.create({
      propertyId: property.id,
      channel: 'ota',
      externalId: input.payload.externalId,
      bookingId: null,
      payloadHash,
      status: 'PENDING',
    }));

    const actor = await this.users.findOne({
      where: { propertyId: property.id, role: UserRole.SUPER_ADMIN },
    });
    if (!actor) {
      throw new BadRequestException('No property administrator can own a channel booking');
    }

    let guest = await this.guests.findOne({
      where: { email: input.payload.email.toLowerCase(), propertyId: property.id },
    });
    if (!guest) {
      guest = await this.guests.save(this.guests.create({
        firstName: input.payload.firstName,
        lastName: input.payload.lastName,
        email: input.payload.email.toLowerCase(),
        phone: input.payload.phone,
        propertyId: property.id,
      }));
    }

    const booking = await this.bookings.create(
      {
        guestId: guest.id,
        roomId: input.payload.roomId,
        checkInDate: input.payload.checkInDate,
        checkOutDate: input.payload.checkOutDate,
        numberOfGuests: input.payload.numberOfGuests,
        bookingSource: 'channel',
      },
      { id: actor.id, role: UserRole.FRONT_DESK, propertyId: property.id },
    );

    pending.bookingId = booking.id;
    pending.status = 'ACCEPTED';
    await this.events.save(pending);
    return {
      replayed: false,
      bookingId: booking.id,
      confirmationNumber: booking.confirmationNumber,
      externalId: input.payload.externalId,
    };
  }

  private secret(): string | null {
    const value = this.config.get<string>('CHANNEL_WEBHOOK_SECRET');
    if (!value || value.trim().length < 32) {
      return null;
    }
    return value.trim();
  }
}
