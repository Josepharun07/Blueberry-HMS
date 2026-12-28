import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { UserRole, RoleHierarchy } from '../../common/enums/user-role.enum';
import { CustomLoggerService } from '../../common/logging/logger.service';
import {
  assertPaise,
  calendarDateInTimeZone,
  decimalToPaise,
  MoneyError,
  nightsBetween,
  paiseToRupeeString,
  paymentStatusFor,
  quoteStay,
  StayQuote,
  subtractPaise,
} from '../../common/money/money';
import { Guest } from '../guests/entities/guest.entity';
import { Room, RoomStatus, RoomType } from '../rooms/entities/room.entity';
import { CreateBookingDto } from './dto/create-booking.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { Booking, BookingStatus, PaymentStatus } from './entities/booking.entity';
import { Payment } from './entities/payment.entity';
import { LedgerResult, LedgerService } from './ledger.service';
import { FolioService } from '../folio/folio.service';
import { OutboxService } from '../outbox/outbox.service';
import { LocksService } from '../locks/locks.service';
import { LockAction } from '../locks/entities/lock-job.entity';
import { Property } from '../property/entities/property.entity';
import { assertPropertyScope } from '../../common/authz/property-scope';
import { assertTransition } from './reservation-state';
import { occupyingStaySql, publicHoldExpiresAt } from './stay-inventory';
import { cleanOptionalGuestText } from '../../common/validation/guest-text';

export interface StayAvailabilityQuery {
  checkInDate: string;
  checkOutDate: string;
  guests: number;
  roomType?: RoomType;
}

export interface StayOffer {
  roomId: string;
  roomNumber: string;
  type: RoomType;
  nightlyRate: string;
  maxOccupancy: number;
  viewType: string;
  description: string;
  status: RoomStatus;
}

export interface DeskActor {
  id: string;
  role: UserRole;
  propertyId?: string;
}

export interface BookingQuote extends StayQuote {
  roomId: string;
  nightlyRate: string;
  taxAmount: string;
  discountAmount: string;
  totalAmount: string;
  currency: 'INR';
}

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(Room)
    private readonly roomRepository: Repository<Room>,
    @InjectRepository(Guest)
    private readonly guestRepository: Repository<Guest>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly logger: CustomLoggerService,
    private readonly ledger: LedgerService,
    private readonly folios: FolioService,
    private readonly outbox: OutboxService,
    private readonly locks: LocksService,
    @InjectRepository(Property)
    private readonly propertyRepository: Repository<Property>,
  ) {}

  async quote(dto: CreateBookingDto, actor: DeskActor): Promise<BookingQuote> {
    return this.quoteRoom(
      {
        roomId: dto.roomId,
        checkInDate: dto.checkInDate,
        checkOutDate: dto.checkOutDate,
        numberOfGuests: dto.numberOfGuests,
        discountBasisPoints: dto.discountBasisPoints,
        discountReason: dto.discountReason,
      },
      actor,
    );
  }

  async quoteRoom(
    input: {
      roomId: string;
      checkInDate: string;
      checkOutDate: string;
      numberOfGuests: number;
      discountBasisPoints?: number;
      discountReason?: string;
    },
    actor: DeskActor,
  ): Promise<BookingQuote> {
    const room = await this.roomRepository.findOne({ where: { id: input.roomId } });
    if (!room || !room.isActive) {
      throw new NotFoundException('Room not found');
    }
    assertPropertyScope(room.propertyId, actor.propertyId);
    await this.assertRoomSellable(room, input.checkInDate, input.checkOutDate);
    return this.priceStay(input, actor, {
      nightlyRatePaise: decimalToPaise(room.basePrice),
      maxOccupancy: room.maxOccupancy,
      blocked: room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE,
    }).quote;
  }

  async searchAvailability(query: StayAvailabilityQuery, propertyId: string): Promise<{
    checkInDate: string;
    checkOutDate: string;
    rooms: StayOffer[];
  }> {
    try {
      nightsBetween(query.checkInDate, query.checkOutDate);
    } catch (error) {
      throw this.moneyError(error);
    }

    const rooms = await this.roomRepository.find({
      where: { isActive: true, propertyId },
      order: { roomNumber: 'ASC' },
    });
    const occupied = await this.occupiedRoomIds(propertyId, query.checkInDate, query.checkOutDate);
    const available: StayOffer[] = [];
    for (const room of rooms) {
      if (query.roomType && room.type !== query.roomType) continue;
      if (room.maxOccupancy < query.guests) continue;
      if (room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE) continue;
      if (occupied.has(room.id)) continue;
      available.push({
        roomId: room.id,
        roomNumber: room.roomNumber,
        type: room.type,
        nightlyRate: room.basePrice,
        maxOccupancy: room.maxOccupancy,
        viewType: room.viewType,
        description: room.description,
        status: room.status,
      });
    }
    return { checkInDate: query.checkInDate, checkOutDate: query.checkOutDate, rooms: available };
  }

  async create(
    dto: CreateBookingDto,
    actor: DeskActor,
    options?: { publicIdempotencyKey?: string; holdForDesk?: boolean; guestAccountId?: string },
  ): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const guest = await manager.findOne(Guest, { where: { id: dto.guestId } });
      if (!guest) {
        throw new NotFoundException('Guest not found');
      }
      assertPropertyScope(guest.propertyId, actor.propertyId);

      const room = await manager.findOne(Room, {
        where: { id: dto.roomId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!room || !room.isActive) {
        throw new NotFoundException('Room not found');
      }
      assertPropertyScope(room.propertyId, actor.propertyId);

      const priced = this.priceStay(dto, actor, {
        nightlyRatePaise: decimalToPaise(room.basePrice),
        maxOccupancy: room.maxOccupancy,
        blocked: room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE,
      });

      await this.assertNoOverlap(manager, room.id, dto.checkInDate, dto.checkOutDate);

      const booking = manager.create(Booking, {
        guestId: guest.id,
        roomId: room.id,
        checkInDate: dto.checkInDate,
        checkOutDate: dto.checkOutDate,
        numberOfGuests: dto.numberOfGuests,
        numberOfNights: priced.quote.nights,
        roomRate: priced.quote.nightlyRate,
        taxAmount: priced.quote.taxAmount,
        discountAmount: priced.quote.discountAmount,
        totalAmount: priced.quote.totalAmount,
        paidAmount: paiseToRupeeString(0),
        paymentStatus: paymentStatusFor(0, priced.quote.totalPaise) as PaymentStatus,
        specialRequests: cleanOptionalGuestText(dto.specialRequests, 1000, 'Special requests') || null,
        internalNotes: this.withDiscountNote(
          cleanOptionalGuestText(dto.internalNotes, 1000, 'Internal notes'),
          priced.discountReason,
        ),
        bookingSource: dto.bookingSource?.trim() || null,
        createdBy: actor.id,
        confirmationNumber: this.confirmationNumber(dto.checkInDate),
        publicIdempotencyKey: options?.publicIdempotencyKey ?? null,
        guestAccountId: options?.guestAccountId ?? null,
        status: options?.holdForDesk ? BookingStatus.PENDING : BookingStatus.CONFIRMED,
        holdExpiresAt: options?.holdForDesk ? publicHoldExpiresAt() : null,
      });
      const propertyId = await this.resolvePropertyId(actor, room.propertyId);
      booking.propertyId = propertyId;
      const saved = await manager.save(booking);

      await this.folios.openForBooking(manager, {
        propertyId,
        bookingId: saved.id,
        guestId: guest.id,
        roomPaise: priced.quote.roomPaise,
        discountPaise: priced.quote.discountPaise,
        taxPaise: priced.quote.taxPaise,
      });
      await this.outbox.enqueue(manager, {
        propertyId,
        eventType: 'ReservationCreated',
        payload: {
          bookingId: saved.id,
          confirmationNumber: saved.confirmationNumber,
        },
      });

      this.logger.audit('BOOKING_CREATED', actor.id, {
        bookingId: saved.id,
        confirmationNumber: saved.confirmationNumber,
        roomId: room.id,
        totalPaise: priced.quote.totalPaise,
      });

      return saved;
    });
  }

  findAll(propertyId: string): Promise<Booking[]> {
    return this.bookingRepository.find({
      where: { propertyId },
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }

  async findOne(id: string, propertyId?: string): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id },
      relations: ['payments'],
    });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    assertPropertyScope(booking.propertyId, propertyId);
    return booking;
  }

  async update(id: string, dto: UpdateBookingDto, actor: DeskActor, guard?: (booking: Booking) => void): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await manager.findOne(Booking, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });
      if (!booking) {
        throw new NotFoundException('Booking not found');
      }
      assertPropertyScope(booking.propertyId, actor.propertyId);
      guard?.(booking);

      const scheduleChange =
        dto.roomId !== undefined ||
        dto.checkInDate !== undefined ||
        dto.checkOutDate !== undefined ||
        dto.numberOfGuests !== undefined ||
        dto.discountBasisPoints !== undefined;

      if (scheduleChange && ![BookingStatus.CONFIRMED, BookingStatus.PENDING].includes(booking.status)) {
        throw new BadRequestException('Stay details can only change before check-in');
      }

      if (dto.specialRequests !== undefined) {
        booking.specialRequests = cleanOptionalGuestText(dto.specialRequests, 1000, 'Special requests') || null;
      }
      if (dto.internalNotes !== undefined) {
        booking.internalNotes = cleanOptionalGuestText(dto.internalNotes, 1000, 'Internal notes') || null;
      }

      if (scheduleChange) {
        const previous = {
          roomPaise: decimalToPaise(booking.roomRate) * booking.numberOfNights,
          discountPaise: decimalToPaise(booking.discountAmount),
          taxPaise: decimalToPaise(booking.taxAmount),
        };
        const roomId = dto.roomId ?? booking.roomId;
        const room = await manager.findOne(Room, {
          where: { id: roomId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!room || !room.isActive) {
          throw new NotFoundException('Room not found');
        }
        assertPropertyScope(room.propertyId, actor.propertyId);

        const next: CreateBookingDto = {
          guestId: booking.guestId,
          roomId,
          checkInDate: dto.checkInDate ?? this.asCalendarDate(booking.checkInDate),
          checkOutDate: dto.checkOutDate ?? this.asCalendarDate(booking.checkOutDate),
          numberOfGuests: dto.numberOfGuests ?? booking.numberOfGuests,
          discountBasisPoints: dto.discountBasisPoints,
          discountReason: dto.discountReason,
          specialRequests: booking.specialRequests ?? undefined,
          internalNotes: booking.internalNotes ?? undefined,
        };

        const priced = this.priceStay(next, actor, {
          nightlyRatePaise: decimalToPaise(room.basePrice),
          maxOccupancy: room.maxOccupancy,
          blocked: room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE,
        });
        const paidPaise = decimalToPaise(booking.paidAmount);
        if (priced.quote.totalPaise < paidPaise) {
          throw new ConflictException('The new total is below the amount already received');
        }

        await this.assertNoOverlap(manager, room.id, next.checkInDate, next.checkOutDate, booking.id);

        booking.roomId = room.id;
        booking.checkInDate = next.checkInDate as unknown as Date;
        booking.checkOutDate = next.checkOutDate as unknown as Date;
        booking.numberOfGuests = next.numberOfGuests;
        booking.numberOfNights = priced.quote.nights;
        booking.roomRate = priced.quote.nightlyRate;
        booking.taxAmount = priced.quote.taxAmount;
        booking.discountAmount = priced.quote.discountAmount;
        booking.totalAmount = priced.quote.totalAmount;
        booking.paymentStatus = paymentStatusFor(paidPaise, priced.quote.totalPaise) as PaymentStatus;
        if (priced.discountReason) {
          booking.internalNotes = this.withDiscountNote(booking.internalNotes, priced.discountReason);
        }
        await this.folios.repriceStay(manager, booking.id, previous, {
          roomPaise: priced.quote.roomPaise,
          discountPaise: priced.quote.discountPaise,
          taxPaise: priced.quote.taxPaise,
        });
      }

      const saved = await manager.save(booking);
      this.logger.audit('BOOKING_UPDATED', actor.id, {
        bookingId: saved.id,
        roomId: saved.roomId,
        checkInDate: this.asCalendarDate(saved.checkInDate),
        checkOutDate: this.asCalendarDate(saved.checkOutDate),
      });
      return saved;
    });
  }

  async checkIn(id: string, actor: DeskActor): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id, actor.propertyId);
      try {
        assertTransition(booking.status, BookingStatus.CHECKED_IN);
      } catch {
        throw new BadRequestException('Only confirmed bookings can be checked in');
      }

      const today = calendarDateInTimeZone(this.timeZone());
      const checkIn = this.asCalendarDate(booking.checkInDate);
      const checkOut = this.asCalendarDate(booking.checkOutDate);
      if (today < checkIn || today >= checkOut) {
        throw new BadRequestException('Check-in is only allowed during the booked stay');
      }

      const guest = await manager.findOne(Guest, { where: { id: booking.guestId } });
      if (!guest?.idType?.trim() || !guest.idNumber?.trim()) {
        throw new BadRequestException('Record the guest identity document before check-in');
      }

      const room = await manager.findOne(Room, {
        where: { id: booking.roomId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!room) {
        throw new NotFoundException('Room not found');
      }
      if (room.status === RoomStatus.OCCUPIED || room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE) {
        throw new ConflictException('Room cannot be occupied in its current state');
      }

      booking.status = BookingStatus.CHECKED_IN;
      booking.actualCheckInTime = new Date();
      room.status = RoomStatus.OCCUPIED;
      await manager.save(room);
      const saved = await manager.save(booking);
      if (saved.propertyId) {
        await this.outbox.enqueue(manager, {
          propertyId: saved.propertyId,
          eventType: 'GuestCheckedIn',
          payload: { bookingId: saved.id, confirmationNumber: saved.confirmationNumber },
        });
        await this.locks.enqueue(manager, {
          propertyId: saved.propertyId,
          bookingId: saved.id,
          roomId: saved.roomId,
          action: LockAction.ENCODE,
        });
      }
      this.logger.audit('BOOKING_CHECKED_IN', actor.id, { bookingId: id, roomId: room.id });
      return saved;
    });
  }

  async checkOut(id: string, actor: DeskActor): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id, actor.propertyId);
      try {
        assertTransition(booking.status, BookingStatus.CHECKED_OUT);
      } catch {
        throw new BadRequestException('Only checked-in bookings can be checked out');
      }
      const paid = decimalToPaise(booking.paidAmount);
      const total = decimalToPaise(booking.totalAmount);
      const folioDue = await this.folios.openBalancePaise(manager, booking.id);
      if (paid < total || (folioDue ?? 0) > 0) {
        throw new ConflictException('Balance is still due');
      }

      booking.status = BookingStatus.CHECKED_OUT;
      booking.actualCheckOutTime = new Date();
      await manager.update(Room, booking.roomId, { status: RoomStatus.CLEANING });
      const saved = await manager.save(booking);
      if (saved.propertyId) {
        await this.folios.closeForBooking(manager, saved.id);
        await this.outbox.enqueue(manager, {
          propertyId: saved.propertyId,
          eventType: 'GuestCheckedOut',
          payload: { bookingId: saved.id, confirmationNumber: saved.confirmationNumber },
        });
        await this.locks.enqueue(manager, {
          propertyId: saved.propertyId,
          bookingId: saved.id,
          roomId: saved.roomId,
          action: LockAction.REVOKE,
        });
      }
      this.logger.audit('BOOKING_CHECKED_OUT', actor.id, { bookingId: id });
      return saved;
    });
  }

  async confirm(id: string, actor: DeskActor): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id, actor.propertyId);
      try {
        assertTransition(booking.status, BookingStatus.CONFIRMED);
      } catch {
        throw new BadRequestException('Only a pending reservation request can be confirmed');
      }

      const room = await manager.findOne(Room, {
        where: { id: booking.roomId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!room || !room.isActive) {
        throw new NotFoundException('Room not found');
      }
      if (room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE) {
        throw new ConflictException('Room is blocked and cannot be sold');
      }
      await this.assertNoOverlap(
        manager,
        room.id,
        this.asCalendarDate(booking.checkInDate),
        this.asCalendarDate(booking.checkOutDate),
        booking.id,
      );

      booking.status = BookingStatus.CONFIRMED;
      booking.holdExpiresAt = null;
      const saved = await manager.save(booking);
      this.logger.audit('BOOKING_CONFIRMED', actor.id, {
        bookingId: saved.id,
        confirmationNumber: saved.confirmationNumber,
      });
      return saved;
    });
  }

  async cancel(id: string, actor: DeskActor, guard?: (booking: Booking) => void): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id, actor.propertyId);
      guard?.(booking);
      if (booking.status === BookingStatus.CHECKED_OUT || booking.status === BookingStatus.CANCELLED) {
        throw new BadRequestException('This booking can no longer be cancelled');
      }
      if (booking.status === BookingStatus.CHECKED_IN) {
        await manager.update(Room, booking.roomId, { status: RoomStatus.CLEANING });
      }
      booking.status = BookingStatus.CANCELLED;
      booking.holdExpiresAt = null;
      const saved = await manager.save(booking);
      this.logger.audit('BOOKING_CANCELLED', actor.id, {
        bookingId: id,
        paidAmount: saved.paidAmount,
      });
      return saved;
    });
  }

  async markNoShow(id: string, actor: DeskActor): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id, actor.propertyId);
      if (booking.status !== BookingStatus.CONFIRMED) {
        throw new BadRequestException('Only a confirmed booking can be marked as a no-show');
      }
      const today = calendarDateInTimeZone(this.timeZone());
      if (today <= this.asCalendarDate(booking.checkInDate)) {
        throw new BadRequestException('A no-show can be recorded only after the check-in date');
      }
      booking.status = BookingStatus.NO_SHOW;
      const saved = await manager.save(booking);
      this.logger.audit('BOOKING_NO_SHOW', actor.id, { bookingId: id });
      return saved;
    });
  }

  async invoice(id: string, propertyId: string) {
    const booking = await this.bookingRepository.findOne({
      where: { id },
      relations: { guest: true, room: true, payments: true },
    });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    assertPropertyScope(booking.propertyId, propertyId);

    const nights = booking.numberOfNights;
    if (!Number.isSafeInteger(nights) || nights < 1 || nights > 366) {
      throw new BadRequestException('Stay length is invalid');
    }
    let accommodationPaise: number;
    let balance: number;
    try {
      const nightly = decimalToPaise(booking.roomRate);
      accommodationPaise = nightly * nights;
      assertPaise(accommodationPaise, 'accommodation');
      balance = subtractPaise(decimalToPaise(booking.totalAmount), decimalToPaise(booking.paidAmount));
    } catch (error) {
      throw this.moneyError(error);
    }
    const payments = [...(booking.payments ?? [])].sort(
      (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
    );
    const folio = await this.folios.getByBooking(id, propertyId).catch(() => null);
    const extraLines = (folio?.lines ?? [])
      .filter((line) => line.kind === 'CHARGE' && line.sourceType !== 'booking')
      .map((line) => ({
        description: line.description,
        amount: paiseToRupeeString(line.amountPaise),
      }));
    if (folio) {
      balance = folio.balancePaise;
    }

    return {
      confirmationNumber: booking.confirmationNumber,
      status: booking.status,
      currency: 'INR' as const,
      propertyLegalName: this.config.get<string>('PROPERTY_LEGAL_NAME') || null,
      propertyGstin: this.config.get<string>('PROPERTY_GSTIN') || null,
      taxBasisPoints: this.taxRate(),
      guest: {
        id: booking.guest?.id ?? booking.guestId,
        firstName: booking.guest?.firstName ?? '',
        lastName: booking.guest?.lastName ?? '',
      },
      roomNumber: booking.room?.roomNumber ?? '',
      checkInDate: this.asCalendarDate(booking.checkInDate),
      checkOutDate: this.asCalendarDate(booking.checkOutDate),
      nights,
      lines: [
        { description: 'Accommodation', amount: paiseToRupeeString(accommodationPaise) },
        { description: 'Discount', amount: booking.discountAmount },
        { description: 'Tax', amount: booking.taxAmount },
        ...extraLines,
      ],
      totalAmount: folio
        ? paiseToRupeeString(decimalToPaise(booking.paidAmount) + Math.max(folio.balancePaise, 0))
        : booking.totalAmount,
      paidAmount: booking.paidAmount,
      balanceAmount: paiseToRupeeString(balance),
      payments: payments.map((payment) => ({
        id: payment.id,
        entryType: payment.entryType,
        paymentMethod: payment.paymentMethod,
        amount: payment.amount,
        createdAt: payment.createdAt,
      })),
    };
  }

  async recordPayment(bookingId: string, dto: CreatePaymentDto, idempotencyKey: string, actor: DeskActor): Promise<LedgerResult> {
    await this.findOne(bookingId, actor.propertyId);
    return this.ledger.recordReceipt({
      bookingId,
      amount: dto.amount,
      paymentMethod: dto.paymentMethod,
      reference: dto.reference,
      notes: dto.notes,
      idempotencyKey,
      userId: actor.id,
    });
  }

  async reversePayment(
    bookingId: string,
    paymentId: string,
    reason: string,
    idempotencyKey: string,
    actor: DeskActor,
  ): Promise<LedgerResult> {
    this.assertManager(actor);
    await this.findOne(bookingId, actor.propertyId);
    return this.ledger.reverseReceipt({
      bookingId,
      paymentId,
      reason,
      idempotencyKey,
      userId: actor.id,
    });
  }

  async getPayments(bookingId: string, propertyId: string): Promise<Payment[]> {
    await this.findOne(bookingId, propertyId);
    return this.paymentRepository.find({
      where: { bookingId },
      order: { createdAt: 'DESC' },
    });
  }

  remove(): never {
    throw new ForbiddenException('Bookings are part of the financial record and cannot be deleted');
  }

  private priceStay(
    dto: Pick<CreateBookingDto, 'roomId' | 'checkInDate' | 'checkOutDate' | 'numberOfGuests' | 'discountBasisPoints' | 'discountReason'>,
    actor: DeskActor,
    room: { nightlyRatePaise: number; maxOccupancy: number; blocked: boolean },
  ): { quote: BookingQuote; discountReason?: string } {
    if (room.blocked) {
      throw new ConflictException('Room is blocked and cannot be sold');
    }
    if (dto.numberOfGuests > room.maxOccupancy) {
      throw new BadRequestException('Party size exceeds the room occupancy');
    }

    let nights = 0;
    try {
      nights = nightsBetween(dto.checkInDate, dto.checkOutDate);
    } catch (error) {
      throw this.moneyError(error);
    }

    if (room.nightlyRatePaise <= 0) {
      throw new BadRequestException('Room rate is not configured');
    }

    const discountBasisPoints = dto.discountBasisPoints ?? 0;
    let discountReason: string | undefined;
    if (discountBasisPoints > 0) {
      this.assertManager(actor);
      if (discountBasisPoints > this.discountCap()) {
        throw new BadRequestException('Discount exceeds the configured maximum');
      }
      discountReason = dto.discountReason?.trim();
      if (!discountReason) {
        throw new BadRequestException('A discount reason is required');
      }
    }

    let stay: StayQuote;
    try {
      stay = quoteStay({
        nightlyRatePaise: room.nightlyRatePaise,
        nights,
        taxBasisPoints: this.taxRate(),
        discountBasisPoints,
      });
    } catch (error) {
      throw this.moneyError(error);
    }

    return {
      discountReason,
      quote: {
        ...stay,
        roomId: dto.roomId,
        nightlyRate: paiseToRupeeString(room.nightlyRatePaise),
        taxAmount: paiseToRupeeString(stay.taxPaise),
        discountAmount: paiseToRupeeString(stay.discountPaise),
        totalAmount: paiseToRupeeString(stay.totalPaise),
        currency: 'INR',
      },
    };
  }

  private async assertNoOverlap(
    manager: EntityManager,
    roomId: string,
    checkIn: string,
    checkOut: string,
    ignoreBookingId?: string,
  ): Promise<void> {
    const query = manager
      .createQueryBuilder(Booking, 'booking')
      .where('booking.roomId = :roomId', { roomId })
      .andWhere(occupyingStaySql('booking'))
      .andWhere('booking.checkInDate < :checkOut', { checkOut })
      .andWhere('booking.checkOutDate > :checkIn', { checkIn });

    if (ignoreBookingId) {
      query.andWhere('booking.id != :ignoreBookingId', { ignoreBookingId });
    }

    const conflicts = await query.getCount();
    if (conflicts > 0) {
      throw new ConflictException('Room is not available for the selected dates');
    }
  }

  async calendar(from: string, to: string, propertyId: string): Promise<Booking[]> {
    return this.bookingRepository
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.guest', 'guest')
      .leftJoinAndSelect('booking.room', 'room')
      .where('booking.propertyId = :propertyId', { propertyId })
      .andWhere('booking.checkInDate < :to', { to })
      .andWhere('booking.checkOutDate > :from', { from })
      .andWhere(occupyingStaySql('booking'))
      .orderBy('booking.checkInDate', 'ASC')
      .getMany();
  }

  private async occupiedRoomIds(propertyId: string, checkIn: string, checkOut: string): Promise<Set<string>> {
    const rows = await this.bookingRepository
      .createQueryBuilder('booking')
      .select('booking.roomId', 'roomId')
      .where('booking.propertyId = :propertyId', { propertyId })
      .andWhere(occupyingStaySql('booking'))
      .andWhere('booking.checkInDate < :checkOut', { checkOut })
      .andWhere('booking.checkOutDate > :checkIn', { checkIn })
      .getRawMany<{ roomId: string }>();
    return new Set(rows.map((row) => row.roomId));
  }

  private async assertRoomSellable(room: Room, checkIn: string, checkOut: string, ignoreBookingId?: string) {
    if (room.status === RoomStatus.OUT_OF_ORDER || room.status === RoomStatus.MAINTENANCE) {
      throw new ConflictException('Room is blocked and cannot be sold');
    }
    const query = this.bookingRepository
      .createQueryBuilder('booking')
      .where('booking.roomId = :roomId', { roomId: room.id })
      .andWhere(occupyingStaySql('booking'))
      .andWhere('booking.checkInDate < :checkOut', { checkOut })
      .andWhere('booking.checkOutDate > :checkIn', { checkIn });
    if (ignoreBookingId) {
      query.andWhere('booking.id != :ignoreBookingId', { ignoreBookingId });
    }
    if ((await query.getCount()) > 0) {
      throw new ConflictException('Room is not available for the selected dates');
    }
  }

  private async resolvePropertyId(actor: DeskActor, roomPropertyId: string | null): Promise<string> {
    if (actor.propertyId) {
      return actor.propertyId;
    }
    if (roomPropertyId) {
      return roomPropertyId;
    }
    const property = await this.propertyRepository.findOne({ where: { isActive: true } });
    if (!property) {
      throw new BadRequestException('Property is not configured');
    }
    return property.id;
  }

  private async lockBooking(manager: EntityManager, id: string, propertyId?: string): Promise<Booking> {
    const booking = await manager
      .createQueryBuilder(Booking, 'booking')
      .setFindOptions({ loadEagerRelations: false })
      .setLock('pessimistic_write', undefined, ['booking'])
      .where('booking.id = :id', { id })
      .getOne();
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    assertPropertyScope(booking.propertyId, propertyId);
    return booking;
  }

  private assertManager(actor: DeskActor): void {
    if ((RoleHierarchy[actor.role] ?? 0) < RoleHierarchy[UserRole.MANAGER]) {
      throw new ForbiddenException('A manager must approve this');
    }
  }

  private taxRate(): number {
    return Number(this.config.getOrThrow('TAX_ROOM_BASIS_POINTS'));
  }

  private discountCap(): number {
    return Number(this.config.getOrThrow('MAX_DISCOUNT_BASIS_POINTS'));
  }

  private timeZone(): string {
    return this.config.getOrThrow<string>('PROPERTY_TIMEZONE');
  }

  private moneyError(error: unknown): BadRequestException {
    if (error instanceof MoneyError) {
      return new BadRequestException(error.message);
    }
    throw error;
  }

  private withDiscountNote(notes: string | null | undefined, reason?: string): string | null {
    if (!reason) {
      return notes?.trim() || null;
    }
    const line = `Discount reason: ${reason}`;
    return notes?.trim() ? `${notes.trim()}\n${line}` : line;
  }

  private confirmationNumber(checkIn: string): string {
    return `BH${checkIn.replace(/-/g, '')}${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  private asCalendarDate(value: Date | string): string {
    if (typeof value === 'string') {
      return value.slice(0, 10);
    }
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, '0');
    const day = String(value.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
