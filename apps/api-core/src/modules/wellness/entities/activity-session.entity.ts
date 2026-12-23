import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('activity_sessions')
@Index(['propertyId', 'startsAt'])
export class ActivitySession extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ name: 'starts_at', type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'int' })
  capacity: number;

  @Column({ name: 'price_paise', type: 'int' })
  pricePaise: number;
}
