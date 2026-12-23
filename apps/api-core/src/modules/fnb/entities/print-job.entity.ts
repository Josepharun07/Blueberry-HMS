import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('print_jobs')
@Index(['propertyId', 'createdAt'])
export class PrintJob extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @Column({ name: 'station_code', type: 'varchar', length: 40 })
  stationCode: string;

  @Column({ type: 'varchar', length: 20, default: 'QUEUED' })
  status: string;

  @Column({ type: 'text' })
  body: string;
}
