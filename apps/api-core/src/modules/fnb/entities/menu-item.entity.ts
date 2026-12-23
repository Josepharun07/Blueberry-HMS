import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('menu_items')
@Index(['propertyId', 'name'], { unique: true })
export class MenuItem extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'station_id', type: 'uuid' })
  stationId: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  category: string;

  @Column({ name: 'price_paise', type: 'int' })
  pricePaise: number;

  @Column({ name: 'is_available', type: 'boolean', default: true })
  isAvailable: boolean;
}
