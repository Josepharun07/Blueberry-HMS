import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('pos_drafts')
@Index(['propertyId', 'clientDraftId'], { unique: true })
export class PosDraft extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'client_draft_id', type: 'varchar', length: 64 })
  clientDraftId: string;

  @Column({ name: 'table_id', type: 'uuid' })
  tableId: string;

  @Column({ type: 'jsonb' })
  lines: Array<{ menuItemId: string; quantity: number }>;

  @Column({ type: 'varchar', length: 20, default: 'OPEN' })
  status: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
