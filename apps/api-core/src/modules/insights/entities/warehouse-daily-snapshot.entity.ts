import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('warehouse_daily_snapshots')
@Unique(['propertyId', 'businessDate'])
@Index(['propertyId', 'businessDate'])
export class WarehouseDailySnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  @Column({ name: 'sellable_rooms', type: 'int', default: 0 })
  sellableRooms: number;

  @Column({ name: 'occupied_rooms', type: 'int', default: 0 })
  occupiedRooms: number;

  @Column({ name: 'arrivals', type: 'int', default: 0 })
  arrivals: number;

  @Column({ name: 'departures', type: 'int', default: 0 })
  departures: number;

  @Column({ name: 'room_revenue_paise', type: 'bigint', default: 0 })
  roomRevenuePaise: string;

  @Column({ name: 'fnb_revenue_paise', type: 'bigint', default: 0 })
  fnbRevenuePaise: string;

  @Column({ name: 'spa_revenue_paise', type: 'bigint', default: 0 })
  spaRevenuePaise: string;

  @Column({ name: 'activity_revenue_paise', type: 'bigint', default: 0 })
  activityRevenuePaise: string;

  @Column({ name: 'package_revenue_paise', type: 'bigint', default: 0 })
  packageRevenuePaise: string;

  @Column({ name: 'other_revenue_paise', type: 'bigint', default: 0 })
  otherRevenuePaise: string;

  @Column({ name: 'payments_paise', type: 'bigint', default: 0 })
  paymentsPaise: string;

  @Column({ name: 'refreshed_at', type: 'timestamptz' })
  refreshedAt: Date;
}
