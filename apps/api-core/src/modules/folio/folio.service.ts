import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Folio, FolioStatus } from './entities/folio.entity';
import { FolioLine, FolioLineKind } from './entities/folio-line.entity';
import { Property } from '../property/entities/property.entity';
import { Booking, BookingStatus, PaymentStatus } from '../bookings/entities/booking.entity';
import {
  decimalToPaise,
  MoneyError,
  paiseToRupeeString,
  paymentStatusFor,
  rupeesToPaise,
} from '../../common/money/money';
import { CustomLoggerService } from '../../common/logging/logger.service';
import { assertPropertyScope } from '../../common/authz/property-scope';

@Injectable()
export class FolioService {
  constructor(
    @InjectRepository(Folio)
    private readonly folios: Repository<Folio>,
    private readonly dataSource: DataSource,
    private readonly logger: CustomLoggerService,
  ) {}

  async openForBooking(
    manager: EntityManager,
    input: {
      propertyId: string;
      bookingId: string;
      guestId: string;
      roomPaise: number;
      discountPaise: number;
      taxPaise: number;
    },
  ): Promise<Folio> {
    const existing = await manager.findOne(Folio, { where: { bookingId: input.bookingId } });
    if (existing) {
      return existing;
    }

    const folio = await manager.save(
      manager.create(Folio, {
        propertyId: input.propertyId,
        bookingId: input.bookingId,
        guestId: input.guestId,
        status: FolioStatus.OPEN,
        currency: 'INR',
      }),
    );

    const accommodation = input.roomPaise - input.discountPaise;
    await this.append(manager, folio, {
      kind: FolioLineKind.CHARGE,
      amountPaise: accommodation,
      description: 'Accommodation',
      sourceType: 'booking',
      sourceId: input.bookingId,
    });
    if (input.taxPaise > 0) {
      await this.append(manager, folio, {
        kind: FolioLineKind.CHARGE,
        amountPaise: input.taxPaise,
        description: 'Room tax',
        sourceType: 'booking',
        sourceId: input.bookingId,
      });
    }
    return folio;
  }

  async postCharge(
    manager: EntityManager,
    bookingId: string,
    input: { amountPaise: number; description: string; sourceType: string; sourceId: string },
  ): Promise<void> {
    const folio = await manager.findOne(Folio, { where: { bookingId } });
    if (!folio || folio.status !== FolioStatus.OPEN) {
      throw new NotFoundException('Open folio not found');
    }
    await this.append(manager, folio, {
      kind: FolioLineKind.CHARGE,
      amountPaise: input.amountPaise,
      description: input.description,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
    });
  }

  async postPayment(
    manager: EntityManager,
    bookingId: string,
    paymentId: string,
    amountPaise: number,
  ): Promise<void> {
    const folio = await manager.findOne(Folio, { where: { bookingId } });
    if (!folio) {
      return;
    }
    await this.append(manager, folio, {
      kind: FolioLineKind.PAYMENT,
      amountPaise: -amountPaise,
      description: 'Payment received',
      sourceType: 'payment',
      sourceId: paymentId,
    });
  }

  async postReversal(
    manager: EntityManager,
    bookingId: string,
    paymentId: string,
    amountPaise: number,
  ): Promise<void> {
    const folio = await manager.findOne(Folio, { where: { bookingId } });
    if (!folio) {
      return;
    }
    await this.append(manager, folio, {
      kind: FolioLineKind.REVERSAL,
      amountPaise,
      description: 'Payment reversal',
      sourceType: 'payment',
      sourceId: paymentId,
    });
  }

  async repriceStay(
    manager: EntityManager,
    bookingId: string,
    previous: { roomPaise: number; discountPaise: number; taxPaise: number },
    next: { roomPaise: number; discountPaise: number; taxPaise: number },
  ): Promise<void> {
    const folio = await manager.findOne(Folio, { where: { bookingId } });
    if (!folio || folio.status !== FolioStatus.OPEN) {
      return;
    }
    const accommodationDelta = next.roomPaise - next.discountPaise - (previous.roomPaise - previous.discountPaise);
    const taxDelta = next.taxPaise - previous.taxPaise;
    if (accommodationDelta !== 0) {
      await this.append(manager, folio, {
        kind: FolioLineKind.CHARGE,
        amountPaise: accommodationDelta,
        description: 'Stay reprice',
        sourceType: 'booking',
        sourceId: bookingId,
      });
    }
    if (taxDelta !== 0) {
      await this.append(manager, folio, {
        kind: FolioLineKind.CHARGE,
        amountPaise: taxDelta,
        description: 'Room tax reprice',
        sourceType: 'booking',
        sourceId: bookingId,
      });
    }
  }

  async closeForBooking(manager: EntityManager, bookingId: string): Promise<void> {
    const folio = await manager.findOne(Folio, { where: { bookingId } });
    if (!folio || folio.status === FolioStatus.CLOSED) {
      return;
    }
    folio.status = FolioStatus.CLOSED;
    await manager.save(folio);
  }

  async postIncidental(
    bookingId: string,
    propertyId: string,
    actorId: string,
    input: { amount: string; description: string },
  ) {
    const description = input.description.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (description.length < 2 || description.length > 120) {
      throw new BadRequestException('Describe the charge in 2 to 120 characters');
    }
    let amountPaise: number;
    try {
      amountPaise = rupeesToPaise(input.amount);
    } catch (error) {
      throw new BadRequestException(error instanceof MoneyError ? error.message : 'Amount is invalid');
    }
    if (amountPaise <= 0) {
      throw new BadRequestException('Charge amount must be greater than zero');
    }

    await this.dataSource.transaction(async (manager) => {
      const booking = await manager
        .createQueryBuilder(Booking, 'booking')
        .setLock('pessimistic_write', undefined, ['booking'])
        .where('booking.id = :bookingId', { bookingId })
        .getOne();
      if (!booking) {
        throw new NotFoundException('Booking not found');
      }
      assertPropertyScope(booking.propertyId, propertyId);
      if (booking.status !== BookingStatus.CHECKED_IN) {
        throw new ConflictException('Incidentals can be posted only while the guest is in house');
      }

      await this.postCharge(manager, bookingId, {
        amountPaise,
        description,
        sourceType: 'incidental',
        sourceId: randomUUID(),
      });

      let nextTotal: number;
      let paid: number;
      try {
        nextTotal = decimalToPaise(booking.totalAmount) + amountPaise;
        paid = decimalToPaise(booking.paidAmount);
        booking.totalAmount = paiseToRupeeString(nextTotal);
        booking.paymentStatus = paymentStatusFor(paid, nextTotal) as PaymentStatus;
      } catch (error) {
        throw new BadRequestException(error instanceof MoneyError ? error.message : 'Charge could not be posted');
      }
      await manager.save(booking);
    });

    this.logger.audit('FOLIO_CHARGE_POSTED', actorId, { bookingId, amountPaise, description });
    return this.getByBooking(bookingId, propertyId);
  }

  async openBalancePaise(manager: EntityManager, bookingId: string): Promise<number | null> {
    const folio = await manager.findOne(Folio, { where: { bookingId }, relations: ['lines'] });
    if (!folio) {
      return null;
    }
    return (folio.lines ?? []).reduce((sum, line) => sum + Number(line.amountPaise), 0);
  }

  async getByBooking(bookingId: string, propertyId: string) {
    const folio = await this.folios.findOne({
      where: { bookingId, propertyId },
      relations: ['lines'],
    });
    if (!folio) {
      throw new NotFoundException('Folio not found');
    }
    const lines = [...(folio.lines ?? [])].sort(
      (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
    );
    const balancePaise = lines.reduce((sum, line) => sum + Number(line.amountPaise), 0);
    return {
      id: folio.id,
      bookingId: folio.bookingId,
      status: folio.status,
      currency: folio.currency,
      balancePaise,
      lines: lines.map((line) => ({
        id: line.id,
        kind: line.kind,
        amountPaise: Number(line.amountPaise),
        description: line.description,
        sourceType: line.sourceType,
        createdAt: line.createdAt,
      })),
    };
  }

  async listOpen(propertyId: string) {
    return this.folios.find({
      where: { propertyId },
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }

  private async append(
    manager: EntityManager,
    folio: Folio,
    line: {
      kind: FolioLineKind;
      amountPaise: number;
      description: string;
      sourceType: string;
      sourceId: string;
    },
  ): Promise<void> {
    const property = await manager.findOne(Property, { where: { id: folio.propertyId } });
    await manager.save(
      manager.create(FolioLine, {
        folioId: folio.id,
        propertyId: folio.propertyId,
        kind: line.kind,
        amountPaise: String(line.amountPaise),
        description: line.description,
        sourceType: line.sourceType,
        sourceId: line.sourceId,
        businessDate: property?.businessDate ?? null,
      }),
    );
  }
}
