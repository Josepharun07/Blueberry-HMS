import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('dining_tables')
@Index(['propertyId', 'label'], { unique: true })
export class DiningTable extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'varchar', length: 20 })
  label: string;

  @Column({ type: 'int' })
  seats: number;
}
