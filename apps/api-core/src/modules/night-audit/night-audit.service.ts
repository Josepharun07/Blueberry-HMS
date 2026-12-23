import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { calendarDateInTimeZone } from '../../common/money/money';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { OutletOrder } from '../fnb/entities/outlet-order.entity';
import { OutletOrderStatus } from '../fnb/fnb-state';
import { Property } from '../property/entities/property.entity';
import { InsightsService } from '../insights/insights.service';
import { NightAuditRun } from './entities/night-audit-run.entity';
import {
  canCloseNightAudit,
  nextBusinessDate,
  NightAuditException,
  NightAuditStatus,
} from './night-audit-state';

@Injectable()
export class NightAuditService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    @InjectRepository(Property) private readonly properties: Repository<Property>,
    @InjectRepository(NightAuditRun) private readonly runs: Repository<NightAuditRun>,
    private readonly insights: InsightsService,
  ) {}

  async status(propertyId: string) {
    const property = await this.ensureBusinessDate(propertyId);
    const run = await this.runs.findOne({
      where: { propertyId, businessDate: property.businessDate as string },
    });
    const exceptions = await this.collectExceptions(propertyId, property.businessDate as string);
    return {
      businessDate: property.businessDate,
      run,
      exceptions,
      canClose: canCloseNightAudit(exceptions),
    };
  }

  async run(propertyId: string, actorId: string) {
    const result = await this.dataSource.transaction(async (manager) => {
      const property = await manager.findOne(Property, {
        where: { id: propertyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!property) {
        throw new NotFoundException('Property not found');
      }
      if (!property.businessDate) {
        property.businessDate = calendarDateInTimeZone(this.config.getOrThrow<string>('PROPERTY_TIMEZONE'));
        await manager.save(property);
      }
      const businessDate = property.businessDate;
      const existing = await manager.findOne(NightAuditRun, {
        where: { propertyId, businessDate },
        lock: { mode: 'pessimistic_write' },
      });
      if (existing?.status === NightAuditStatus.CLOSED) {
        throw new ConflictException('This business date is already closed');
      }

      const exceptions = await this.collectExceptions(propertyId, businessDate, manager);
      const status = canCloseNightAudit(exceptions)
        ? NightAuditStatus.CLOSED
        : NightAuditStatus.PENDING_EXCEPTIONS;
      const run = existing ?? manager.create(NightAuditRun, {
        propertyId,
        businessDate,
        startedBy: actorId,
      });
      run.status = status;
      run.exceptions = exceptions;
      run.startedBy = actorId;
      run.closedAt = status === NightAuditStatus.CLOSED ? new Date() : null;
      const saved = await manager.save(run);
      if (status === NightAuditStatus.CLOSED) {
        property.businessDate = nextBusinessDate(businessDate);
        await manager.save(property);
      }
      return {
        businessDate: property.businessDate,
        closedDate: status === NightAuditStatus.CLOSED ? businessDate : null,
        run: saved,
        exceptions,
        canClose: status === NightAuditStatus.CLOSED,
      };
    });
    if (!result.closedDate) {
      return result;
    }
    try {
      await this.insights.refresh(propertyId);
      return { ...result, warehouseRefresh: 'ok' as const };
    } catch {
      return { ...result, warehouseRefresh: 'failed' as const };
    }
  }

  private async ensureBusinessDate(propertyId: string): Promise<Property> {
    const property = await this.properties.findOne({ where: { id: propertyId } });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    if (!property.businessDate) {
      property.businessDate = calendarDateInTimeZone(this.config.getOrThrow<string>('PROPERTY_TIMEZONE'));
      await this.properties.save(property);
    }
    return property;
  }

  private async collectExceptions(
    propertyId: string,
    businessDate: string,
    manager = this.dataSource.manager,
  ): Promise<NightAuditException[]> {
    const departures = await manager
      .createQueryBuilder(Booking, 'booking')
      .where('booking.propertyId = :propertyId', { propertyId })
      .andWhere('booking.status = :status', { status: BookingStatus.CHECKED_IN })
      .andWhere('booking.checkOutDate <= :businessDate', { businessDate })
      .getMany();
    const openOrders = await manager.find(OutletOrder, {
      where: [
        { propertyId, status: OutletOrderStatus.OPEN },
        { propertyId, status: OutletOrderStatus.FIRED },
      ],
      take: 100,
    });
    return [
      ...departures.map((booking) => ({
        code: 'DEPARTURE_STILL_IN_HOUSE' as const,
        message: `${booking.confirmationNumber} is still in house on its departure date.`,
        refId: booking.id,
      })),
      ...openOrders.map((order) => ({
        code: 'OPEN_OUTLET_ORDER' as const,
        message: 'A restaurant check is still open.',
        refId: order.id,
      })),
    ];
  }
}
