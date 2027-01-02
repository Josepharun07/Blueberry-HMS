import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type SignageContentKind = 'VIDEO' | 'IMAGE' | 'SLIDESHOW' | 'MUSIC' | 'WEBSITE' | 'TEXT';
export type SignageFit = 'FIT' | 'FILL' | 'STRETCH';

@Entity('signage_contents')
export class SignageContent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  kind: SignageContentKind;

  @Column({ type: 'jsonb', default: {} })
  payload: Record<string, unknown>;

  @Column({ type: 'varchar', length: 12, default: 'FIT' })
  fit: SignageFit;

  @Column({ name: 'scale_percent', type: 'int', default: 100 })
  scalePercent: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
