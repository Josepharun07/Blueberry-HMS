import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { calendarDateInTimeZone } from '../../common/money/money';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { Property } from '../property/entities/property.entity';
import { WarehouseDailySnapshot } from './entities/warehouse-daily-snapshot.entity';
import { WarehouseOpsSnapshot } from './entities/warehouse-ops-snapshot.entity';
import {
  adrPaise,
  csvCell,
  occupancyRate,
  revparPaise,
  toPaise,
} from './insights-metrics';

const WAREHOUSE_DAYS = 31;
const EXEC_DAYS = 14;
const OPS_FRESH_MS = 45_000;

interface DailyRevenueRow {
  businessDate: string;
  roomRevenuePaise: string;
  fnbRevenuePaise: string;
  spaRevenuePaise: string;
  activityRevenuePaise: string;
  packageRevenuePaise: string;
  otherRevenuePaise: string;
  paymentsPaise: string;
}

interface DailyCountRow {
  businessDate: string;
  count: string;
}

@Injectable()
export class InsightsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    @InjectRepository(Property) private readonly properties: Repository<Property>,
    @InjectRepository(WarehouseDailySnapshot)
    private readonly daily: Repository<WarehouseDailySnapshot>,
    @InjectRepository(WarehouseOpsSnapshot)
    private readonly ops: Repository<WarehouseOpsSnapshot>,
    @InjectRepository(AuditLog) private readonly auditLogs: Repository<AuditLog>,
  ) {}

  async read(propertyId: string) {
    const property = await this.requireProperty(propertyId);
    const businessDate = property.businessDate
      ?? calendarDateInTimeZone(this.config.getOrThrow<string>('PROPERTY_TIMEZONE'));
    const [ops, rows] = await Promise.all([
      this.opsSnapshot(propertyId, businessDate),
      this.daily.find({
        where: { propertyId },
        order: { businessDate: 'DESC' },
        take: EXEC_DAYS,
      }),
    ]);
    return {
      propertyId,
      propertyName: property.name,
      businessDate,
      ops: this.presentOps(ops),
      exec: rows.map((row) => this.presentDaily(row)),
      warehouseReady: rows.length > 0,
      source: 'warehouse',
    };
  }

  async refresh(propertyId: string) {
    const property = await this.requireProperty(propertyId);
    const endDate = property.businessDate
      ?? calendarDateInTimeZone(this.config.getOrThrow<string>('PROPERTY_TIMEZONE'));
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`SET LOCAL statement_timeout = '5s'`);
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`warehouse:${propertyId}`]);
      await this.projectDaily(manager, propertyId, endDate);
      await this.writeOps(manager, propertyId, endDate);
    });
    return this.read(propertyId);
  }

  async exportCsv(propertyId: string, actorId: string) {
    const rows = await this.daily.find({
      where: { propertyId },
      order: { businessDate: 'DESC' },
      take: 90,
    });
    const header = [
      'businessDate',
      'sellableRooms',
      'occupiedRooms',
      'arrivals',
      'departures',
      'roomRevenuePaise',
      'fnbRevenuePaise',
      'spaRevenuePaise',
      'activityRevenuePaise',
      'packageRevenuePaise',
      'otherRevenuePaise',
      'paymentsPaise',
      'adrPaise',
      'revparPaise',
    ];
    const lines = [
      header.join(','),
      ...rows.map((row) => {
        const presented = this.presentDaily(row);
        return [
          presented.businessDate,
          presented.sellableRooms,
          presented.occupiedRooms,
          presented.arrivals,
          presented.departures,
          presented.roomRevenuePaise,
          presented.fnbRevenuePaise,
          presented.spaRevenuePaise,
          presented.activityRevenuePaise,
          presented.packageRevenuePaise,
          presented.otherRevenuePaise,
          presented.paymentsPaise,
          presented.adrPaise ?? '',
          presented.revparPaise ?? '',
        ].map((value) => csvCell(value)).join(',');
      }),
    ];
    await this.auditLogs.save(this.auditLogs.create({
      userId: actorId,
      action: 'EXPORT',
      entity: 'insights',
      entityId: propertyId,
      metadata: { rowCount: rows.length },
    }));
    return lines.join('\n');
  }

  private async opsSnapshot(propertyId: string, businessDate: string) {
    const existing = await this.ops.findOne({ where: { propertyId } });
    const fresh = existing
      && existing.businessDate === businessDate
      && Date.now() - existing.refreshedAt.getTime() < OPS_FRESH_MS;
    if (fresh && existing) {
      return existing;
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`SET LOCAL statement_timeout = '3s'`);
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`ops:${propertyId}`]);
      const current = await manager.findOne(WarehouseOpsSnapshot, { where: { propertyId } });
      const stillFresh = current
        && current.businessDate === businessDate
        && Date.now() - current.refreshedAt.getTime() < OPS_FRESH_MS;
      if (!stillFresh) {
        await this.writeOps(manager, propertyId, businessDate);
      }
    });
    const refreshed = await this.ops.findOne({ where: { propertyId } });
    if (!refreshed) {
      throw new NotFoundException('Operations snapshot is not available');
    }
    return refreshed;
  }

  private async projectDaily(
    manager: DataSource['manager'],
    propertyId: string,
    endDate: string,
  ) {
    const startDate = this.shiftDate(endDate, -(WAREHOUSE_DAYS - 1));
    const sellableRooms = await this.countSellable(manager, propertyId);
    const revenue = await manager.query(
      `SELECT coalesce(business_date, created_at::date)::text AS "businessDate",
              '0'::text AS "roomRevenuePaise",
              coalesce(sum(amount_paise) FILTER (WHERE kind = 'CHARGE' AND source_type = 'outlet_order'), 0)::text AS "fnbRevenuePaise",
              coalesce(sum(amount_paise) FILTER (WHERE kind = 'CHARGE' AND source_type = 'spa_appointment'), 0)::text AS "spaRevenuePaise",
              coalesce(sum(amount_paise) FILTER (WHERE kind = 'CHARGE' AND source_type = 'activity_booking'), 0)::text AS "activityRevenuePaise",
              coalesce(sum(amount_paise) FILTER (WHERE kind = 'CHARGE' AND source_type = 'stay_package'), 0)::text AS "packageRevenuePaise",
              coalesce(sum(amount_paise) FILTER (
                WHERE kind = 'CHARGE'
                  AND (
                    source_type NOT IN ('booking', 'outlet_order', 'spa_appointment', 'activity_booking', 'stay_package')
                    OR (source_type = 'booking' AND description <> 'Accommodation')
                  )
              ), 0)::text AS "otherRevenuePaise",
              coalesce(sum(-amount_paise) FILTER (WHERE kind = 'PAYMENT'), 0)::text AS "paymentsPaise"
       FROM folio_lines
       WHERE property_id = $1
         AND coalesce(business_date, created_at::date) BETWEEN $2::date AND $3::date
       GROUP BY 1`,
      [propertyId, startDate, endDate],
    ) as DailyRevenueRow[];
    const roomRevenue = await manager.query(
      `SELECT (b.check_in_date + night.n)::text AS "businessDate",
              coalesce(sum(
                CASE
                  WHEN night.n = greatest(b.check_out_date - b.check_in_date, 1) - 1
                    THEN fl.amount_paise - (fl.amount_paise / greatest(b.check_out_date - b.check_in_date, 1)) * (greatest(b.check_out_date - b.check_in_date, 1) - 1)
                  ELSE fl.amount_paise / greatest(b.check_out_date - b.check_in_date, 1)
                END
              ), 0)::text AS "roomRevenuePaise"
       FROM folio_lines fl
       JOIN bookings b ON b.id = fl.source_id
       CROSS JOIN LATERAL generate_series(0, greatest(b.check_out_date - b.check_in_date, 1) - 1) AS night(n)
       WHERE fl.property_id = $1
         AND fl.kind = 'CHARGE'
         AND fl.source_type = 'booking'
         AND fl.description = 'Accommodation'
         AND b.status IN ('CHECKED_IN', 'CHECKED_OUT')
         AND (b.check_in_date + night.n) BETWEEN $2::date AND $3::date
       GROUP BY 1`,
      [propertyId, startDate, endDate],
    ) as Array<{ businessDate: string; roomRevenuePaise: string }>;
    const occupied = await manager.query(
      `SELECT d::date::text AS "businessDate", count(b.id)::text AS count
       FROM generate_series($2::date, $3::date, interval '1 day') AS d
       LEFT JOIN bookings b
         ON b.property_id = $1
        AND b.status IN ('CHECKED_IN', 'CHECKED_OUT')
        AND b.check_in_date <= d::date
        AND b.check_out_date > d::date
       GROUP BY d::date`,
      [propertyId, startDate, endDate],
    ) as DailyCountRow[];
    const arrivals = await manager.query(
      `SELECT check_in_date::text AS "businessDate", count(*)::text AS count
       FROM bookings
       WHERE property_id = $1
         AND check_in_date BETWEEN $2::date AND $3::date
         AND status NOT IN ('CANCELLED', 'NO_SHOW')
       GROUP BY check_in_date`,
      [propertyId, startDate, endDate],
    ) as DailyCountRow[];
    const departures = await manager.query(
      `SELECT check_out_date::text AS "businessDate", count(*)::text AS count
       FROM bookings
       WHERE property_id = $1
         AND check_out_date BETWEEN $2::date AND $3::date
         AND status IN ('CHECKED_IN', 'CHECKED_OUT')
       GROUP BY check_out_date`,
      [propertyId, startDate, endDate],
    ) as DailyCountRow[];

    const revenueByDate = new Map(revenue.map((row) => [row.businessDate, row]));
    for (const row of roomRevenue) {
      const current = revenueByDate.get(row.businessDate) ?? {
        businessDate: row.businessDate,
        roomRevenuePaise: '0',
        fnbRevenuePaise: '0',
        spaRevenuePaise: '0',
        activityRevenuePaise: '0',
        packageRevenuePaise: '0',
        otherRevenuePaise: '0',
        paymentsPaise: '0',
      };
      current.roomRevenuePaise = row.roomRevenuePaise;
      revenueByDate.set(row.businessDate, current);
    }
    const occupiedByDate = new Map(occupied.map((row) => [row.businessDate, Number(row.count)]));
    const arrivalsByDate = new Map(arrivals.map((row) => [row.businessDate, Number(row.count)]));
    const departuresByDate = new Map(departures.map((row) => [row.businessDate, Number(row.count)]));
    const refreshedAt = new Date();

    for (let offset = 0; offset < WAREHOUSE_DAYS; offset += 1) {
      const businessDate = this.shiftDate(startDate, offset);
      const money = revenueByDate.get(businessDate);
      await manager.query(
        `INSERT INTO warehouse_daily_snapshots (
           property_id, business_date, sellable_rooms, occupied_rooms, arrivals, departures,
           room_revenue_paise, fnb_revenue_paise, spa_revenue_paise, activity_revenue_paise,
           package_revenue_paise, other_revenue_paise, payments_paise, refreshed_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (property_id, business_date) DO UPDATE SET
           sellable_rooms = EXCLUDED.sellable_rooms,
           occupied_rooms = EXCLUDED.occupied_rooms,
           arrivals = EXCLUDED.arrivals,
           departures = EXCLUDED.departures,
           room_revenue_paise = EXCLUDED.room_revenue_paise,
           fnb_revenue_paise = EXCLUDED.fnb_revenue_paise,
           spa_revenue_paise = EXCLUDED.spa_revenue_paise,
           activity_revenue_paise = EXCLUDED.activity_revenue_paise,
           package_revenue_paise = EXCLUDED.package_revenue_paise,
           other_revenue_paise = EXCLUDED.other_revenue_paise,
           payments_paise = EXCLUDED.payments_paise,
           refreshed_at = EXCLUDED.refreshed_at`,
        [
          propertyId,
          businessDate,
          sellableRooms,
          occupiedByDate.get(businessDate) ?? 0,
          arrivalsByDate.get(businessDate) ?? 0,
          departuresByDate.get(businessDate) ?? 0,
          toPaise(money?.roomRevenuePaise),
          toPaise(money?.fnbRevenuePaise),
          toPaise(money?.spaRevenuePaise),
          toPaise(money?.activityRevenuePaise),
          toPaise(money?.packageRevenuePaise),
          toPaise(money?.otherRevenuePaise),
          toPaise(money?.paymentsPaise),
          refreshedAt,
        ],
      );
    }

    const cursor = await manager.query(
      `SELECT max(created_at) AS "lastFolioCreatedAt" FROM folio_lines WHERE property_id = $1`,
      [propertyId],
    ) as Array<{ lastFolioCreatedAt: Date | null }>;
    await manager.query(
      `INSERT INTO warehouse_projection_cursors (property_id, last_folio_created_at, projected_through, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (property_id) DO UPDATE SET
         last_folio_created_at = EXCLUDED.last_folio_created_at,
         projected_through = EXCLUDED.projected_through,
         updated_at = now()`,
      [propertyId, cursor[0]?.lastFolioCreatedAt ?? null, endDate],
    );
  }

  private async writeOps(
    manager: DataSource['manager'],
    propertyId: string,
    businessDate: string,
  ) {
    const rows = await manager.query(
      `SELECT
         (SELECT count(*) FROM rooms WHERE property_id = $1 AND is_active = true)::int AS "sellableRooms",
         (SELECT count(*) FROM bookings WHERE property_id = $1 AND status = 'CHECKED_IN')::int AS "occupiedRooms",
         (SELECT count(*) FROM bookings
           WHERE property_id = $1 AND check_in_date = $2::date
             AND status NOT IN ('CANCELLED', 'NO_SHOW'))::int AS "arrivalsToday",
         (SELECT count(*) FROM bookings
           WHERE property_id = $1 AND check_out_date = $2::date
             AND status IN ('CHECKED_IN', 'CHECKED_OUT'))::int AS "departuresToday",
         (SELECT count(*) FROM outlet_orders
           WHERE property_id = $1 AND deleted_at IS NULL
             AND status IN ('OPEN', 'FIRED'))::int AS "openChecks",
         (SELECT count(*) FROM kitchen_tickets
           WHERE property_id = $1 AND deleted_at IS NULL
             AND status <> 'COMPLETED')::int AS "queuedTickets",
         (SELECT coalesce(floor(extract(epoch FROM (now() - min(fired_at))) / 60), 0)
            FROM kitchen_tickets
           WHERE property_id = $1 AND deleted_at IS NULL
             AND status <> 'COMPLETED')::int AS "oldestTicketMinutes",
         (SELECT count(*) FROM spa_appointments
           WHERE property_id = $1 AND deleted_at IS NULL
             AND status <> 'CANCELLED'
             AND (starts_at AT TIME ZONE $3)::date = $2::date)::int AS "spaAppointmentsToday",
         (
           (SELECT count(*) FROM bookings b
             JOIN rooms r ON r.id = b.room_id
            WHERE b.property_id = $1 AND b.status = 'CHECKED_IN' AND r.status <> 'OCCUPIED')
           +
           (SELECT count(*) FROM rooms r
            WHERE r.property_id = $1 AND r.is_active = true AND r.status = 'OCCUPIED'
              AND NOT EXISTS (
                SELECT 1 FROM bookings b
                 WHERE b.room_id = r.id AND b.property_id = $1 AND b.status = 'CHECKED_IN'
              ))
         )::int AS "roomDiscrepancies"`,
      [propertyId, businessDate, this.config.getOrThrow<string>('PROPERTY_TIMEZONE')],
    ) as Array<Record<string, number>>;
    const row = rows[0];
    await manager.query(
      `INSERT INTO warehouse_ops_snapshots (
         property_id, business_date, sellable_rooms, occupied_rooms, arrivals_today, departures_today,
         open_checks, queued_tickets, oldest_ticket_minutes, spa_appointments_today,
         room_discrepancies, refreshed_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
       ON CONFLICT (property_id) DO UPDATE SET
         business_date = EXCLUDED.business_date,
         sellable_rooms = EXCLUDED.sellable_rooms,
         occupied_rooms = EXCLUDED.occupied_rooms,
         arrivals_today = EXCLUDED.arrivals_today,
         departures_today = EXCLUDED.departures_today,
         open_checks = EXCLUDED.open_checks,
         queued_tickets = EXCLUDED.queued_tickets,
         oldest_ticket_minutes = EXCLUDED.oldest_ticket_minutes,
         spa_appointments_today = EXCLUDED.spa_appointments_today,
         room_discrepancies = EXCLUDED.room_discrepancies,
         refreshed_at = now()`,
      [
        propertyId,
        businessDate,
        row.sellableRooms,
        row.occupiedRooms,
        row.arrivalsToday,
        row.departuresToday,
        row.openChecks,
        row.queuedTickets,
        row.oldestTicketMinutes,
        row.spaAppointmentsToday,
        row.roomDiscrepancies,
      ],
    );
  }

  private async countSellable(manager: DataSource['manager'], propertyId: string) {
    const rows = await manager.query(
      `SELECT count(*)::int AS count FROM rooms WHERE property_id = $1 AND is_active = true`,
      [propertyId],
    ) as Array<{ count: number }>;
    return rows[0]?.count ?? 0;
  }

  private presentDaily(row: WarehouseDailySnapshot) {
    const roomRevenuePaise = toPaise(row.roomRevenuePaise);
    return {
      businessDate: row.businessDate,
      sellableRooms: row.sellableRooms,
      occupiedRooms: row.occupiedRooms,
      arrivals: row.arrivals,
      departures: row.departures,
      occupancyRate: occupancyRate(row.occupiedRooms, row.sellableRooms),
      roomRevenuePaise,
      fnbRevenuePaise: toPaise(row.fnbRevenuePaise),
      spaRevenuePaise: toPaise(row.spaRevenuePaise),
      activityRevenuePaise: toPaise(row.activityRevenuePaise),
      packageRevenuePaise: toPaise(row.packageRevenuePaise),
      otherRevenuePaise: toPaise(row.otherRevenuePaise),
      paymentsPaise: toPaise(row.paymentsPaise),
      adrPaise: adrPaise(roomRevenuePaise, row.occupiedRooms),
      revparPaise: revparPaise(roomRevenuePaise, row.sellableRooms),
      refreshedAt: row.refreshedAt,
    };
  }

  private presentOps(row: WarehouseOpsSnapshot) {
    return {
      businessDate: row.businessDate,
      sellableRooms: row.sellableRooms,
      occupiedRooms: row.occupiedRooms,
      occupancyRate: occupancyRate(row.occupiedRooms, row.sellableRooms),
      arrivalsToday: row.arrivalsToday,
      departuresToday: row.departuresToday,
      openChecks: row.openChecks,
      queuedTickets: row.queuedTickets,
      oldestTicketMinutes: row.oldestTicketMinutes,
      spaAppointmentsToday: row.spaAppointmentsToday,
      roomDiscrepancies: row.roomDiscrepancies,
      refreshedAt: row.refreshedAt,
    };
  }

  private async requireProperty(propertyId: string) {
    const property = await this.properties.findOne({ where: { id: propertyId } });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    return property;
  }

  private shiftDate(value: string, days: number) {
    const date = new Date(`${value}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }
}
