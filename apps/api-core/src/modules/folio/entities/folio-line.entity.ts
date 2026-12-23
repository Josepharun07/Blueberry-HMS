import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Folio } from './folio.entity';

export enum FolioLineKind {
  CHARGE = 'CHARGE',
  PAYMENT = 'PAYMENT',
  REVERSAL = 'REVERSAL',
}

/** Folio lines are append-only. Corrections are new reversing lines. */
@Entity('folio_lines')
@Index(['folioId', 'createdAt'])
export class FolioLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Folio, (folio) => folio.lines, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'folio_id' })
  folio: Folio;

  @Column({ name: 'folio_id', type: 'uuid' })
  folioId: string;

  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'enum', enum: FolioLineKind })
  kind: FolioLineKind;

  /** Signed integer paise. Charges are positive. Payments are negative. */
  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise: string;

  @Column({ type: 'varchar', length: 200 })
  description: string;

  @Column({ name: 'source_type', type: 'varchar', length: 40 })
  sourceType: string;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId: string;

  @Column({ name: 'business_date', type: 'date', nullable: true })
  businessDate: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
