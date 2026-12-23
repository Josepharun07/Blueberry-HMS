import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('spa_resources')
@Index(['propertyId', 'name'], { unique: true })
export class SpaResource extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;
}
