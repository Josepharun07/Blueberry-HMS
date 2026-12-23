import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { FolioLine } from './folio-line.entity';

export enum FolioStatus {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

@Entity('folios')
@Index(['bookingId'], { unique: true })
export class Folio {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId: string;

  @Column({ name: 'guest_id', type: 'uuid' })
  guestId: string;

  @Column({ type: 'enum', enum: FolioStatus, default: FolioStatus.OPEN })
  status: FolioStatus;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency: string;

  @OneToMany(() => FolioLine, (line) => line.folio)
  lines: FolioLine[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
