import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { StaffNotification } from '../notifications/entities/staff-notification.entity';
import { OutboxEvent } from './entities/outbox-event.entity';

@Injectable()
export class OutboxService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(OutboxEvent)
    private readonly events: Repository<OutboxEvent>,
    @InjectRepository(StaffNotification)
    private readonly notifications: Repository<StaffNotification>,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.publishBatch().catch((error: unknown) => {
        this.logger.warn(error instanceof Error ? error.message : 'Outbox publish failed');
      });
    }, 2000);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async enqueue(
    manager: EntityManager,
    input: { propertyId: string; eventType: string; payload: Record<string, unknown> },
  ): Promise<void> {
    await manager.save(
      manager.create(OutboxEvent, {
        propertyId: input.propertyId,
        eventType: input.eventType,
        payload: input.payload,
        publishedAt: null,
      }),
    );
  }

  async publishBatch(): Promise<number> {
    const pending = await this.events.find({
      where: { publishedAt: IsNull() },
      order: { createdAt: 'ASC' },
      take: 50,
    });
    for (const event of pending) {
      const notice = this.toNotification(event);
      if (notice) {
        await this.notifications.save(this.notifications.create(notice));
      }
      event.publishedAt = new Date();
      await this.events.save(event);
    }
    return pending.length;
  }

  private toNotification(event: OutboxEvent): Partial<StaffNotification> | null {
    const confirmation = typeof event.payload.confirmationNumber === 'string'
      ? event.payload.confirmationNumber
      : 'a stay';
    const bookingId = typeof event.payload.bookingId === 'string' ? event.payload.bookingId : null;
    const href = bookingId ? `/reservations/${bookingId}` : '/reservations';

    switch (event.eventType) {
      case 'ReservationCreated':
        return {
          propertyId: event.propertyId,
          category: 'reservation',
          title: 'New reservation',
          body: `${confirmation} was confirmed.`,
          href,
        };
      case 'GuestCheckedIn':
        return {
          propertyId: event.propertyId,
          category: 'reservation',
          title: 'Guest checked in',
          body: `${confirmation} is now in house.`,
          href,
        };
      case 'GuestCheckedOut':
        return {
          propertyId: event.propertyId,
          category: 'reservation',
          title: 'Guest checked out',
          body: `${confirmation} has departed. The room is waiting for housekeeping.`,
          href,
        };
      case 'PaymentRecorded':
        return {
          propertyId: event.propertyId,
          category: 'payment',
          title: 'Payment recorded',
          body: `A receipt was posted to ${confirmation}.`,
          href: '/payments',
        };
      case 'RoleChanged':
        return {
          propertyId: event.propertyId,
          category: 'system',
          title: 'Role changed',
          body: 'A staff role was updated.',
          href: '/settings',
        };
      default:
        return {
          propertyId: event.propertyId,
          category: 'system',
          title: event.eventType,
          body: 'An operational event was recorded.',
          href: null,
        };
    }
  }
}
