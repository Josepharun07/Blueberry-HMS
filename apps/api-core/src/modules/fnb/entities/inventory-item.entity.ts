import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('inventory_items')
@Index(['propertyId', 'name'], { unique: true })
export class InventoryItem extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  unit: string;

  @Column({ name: 'quantity_on_hand', type: 'int' })
  quantityOnHand: number;

  @Column({ name: 'par_level', type: 'int', default: 0 })
  parLevel: number;
}
