import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { KitchenTicketStatus } from '../fnb-state';

@Entity('kitchen_tickets')
@Index(['propertyId', 'status'])
export class KitchenTicket extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @Column({ name: 'station_id', type: 'uuid' })
  stationId: string;

  @Column({ name: 'table_label', type: 'varchar', length: 20 })
  tableLabel: string;

  @Column({ type: 'varchar', length: 20, default: KitchenTicketStatus.QUEUED })
  status: KitchenTicketStatus;

  @Column({ name: 'fired_at', type: 'timestamptz' })
  firedAt: Date;

  @Column({ type: 'jsonb' })
  items: Array<{ name: string; quantity: number }>;
}
