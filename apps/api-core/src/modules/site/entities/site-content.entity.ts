import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('site_contents')
export class SiteContent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'property_id', type: 'uuid', unique: true })
  propertyId: string;

  @Column({ type: 'jsonb' })
  draft: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  published: Record<string, unknown> | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ name: 'draft_version', type: 'int', default: 1 })
  draftVersion: number;

  @Column({ name: 'published_version', type: 'int', default: 0 })
  publishedVersion: number;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
