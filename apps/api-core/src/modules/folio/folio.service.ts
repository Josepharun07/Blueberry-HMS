import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Folio, FolioStatus } from './entities/folio.entity';
import { FolioLine, FolioLineKind } from './entities/folio-line.entity';
import { Property } from '../property/entities/property.entity';

@Injectable()
export class FolioService {
  constructor(
    @InjectRepository(Folio)
    private readonly folios: Repository<Folio>,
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

  async closeForBooking(manager: EntityManager, bookingId: string): Promise<void> {
    const folio = await manager.findOne(Folio, { where: { bookingId } });
    if (!folio || folio.status === FolioStatus.CLOSED) {
      return;
    }
    folio.status = FolioStatus.CLOSED;
    await manager.save(folio);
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
