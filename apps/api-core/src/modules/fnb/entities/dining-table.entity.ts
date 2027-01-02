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

  @Column({ type: 'varchar', length: 40, default: 'Main room' })
  zone: string;

  @Column({ name: 'pos_x', type: 'int', default: 80 })
  posX: number;

  @Column({ name: 'pos_y', type: 'int', default: 80 })
  posY: number;

  @Column({ name: 'combined_group_id', type: 'uuid', nullable: true })
  combinedGroupId: string | null;
}
