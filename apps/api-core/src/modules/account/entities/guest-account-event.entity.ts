import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { GuestAccount } from './guest-account.entity';

@Entity('guest_account_events')
@Index('guest_account_events_account_idx', ['guestAccountId', 'createdAt'])
export class GuestAccountEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'guest_account_id', type: 'uuid' })
  guestAccountId: string;

  @ManyToOne(() => GuestAccount, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'guest_account_id' })
  guestAccount: GuestAccount;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId: string | null;

  @Column({ name: 'event_type', type: 'varchar', length: 40 })
  eventType: string;

  @Column({ type: 'jsonb', default: {} })
  details: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
