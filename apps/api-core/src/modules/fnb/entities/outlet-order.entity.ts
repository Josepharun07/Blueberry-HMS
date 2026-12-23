import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { OutletOrderStatus } from '../fnb-state';

@Entity('outlet_orders')
@Index(['propertyId', 'status'])
export class OutletOrder extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'table_id', type: 'uuid' })
  tableId: string;

  @Column({ name: 'opened_by', type: 'uuid' })
  openedBy: string;

  @Column({ type: 'varchar', length: 20, default: OutletOrderStatus.OPEN })
  status: OutletOrderStatus;

  @Column({ name: 'fired_at', type: 'timestamptz', nullable: true })
  firedAt: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'settlement', type: 'varchar', length: 20, nullable: true })
  settlement: string | null;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId: string | null;

  @Column({ name: 'subtotal_paise', type: 'int', default: 0 })
  subtotalPaise: number;

  @Column({ name: 'tax_paise', type: 'int', default: 0 })
  taxPaise: number;

  @Column({ name: 'total_paise', type: 'int', default: 0 })
  totalPaise: number;
}
