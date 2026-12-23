import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('warehouse_projection_cursors')
export class WarehouseProjectionCursor {
  @PrimaryColumn({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'last_folio_created_at', type: 'timestamptz', nullable: true })
  lastFolioCreatedAt: Date | null;

  @Column({ name: 'projected_through', type: 'date', nullable: true })
  projectedThrough: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
