import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Check,
  Index,
} from 'typeorm';
import { GuestAccount } from '../../account/entities/guest-account.entity';
import { Guest } from '../../guests/entities/guest.entity';
import { Room } from '../../rooms/entities/room.entity';
import { Payment } from './payment.entity';

export enum BookingStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  CHECKED_IN = 'CHECKED_IN',
  CHECKED_OUT = 'CHECKED_OUT',
  CANCELLED = 'CANCELLED',
  NO_SHOW = 'NO_SHOW',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PARTIAL = 'PARTIAL',
  PAID = 'PAID',
  REFUNDED = 'REFUNDED',
}

@Entity('bookings')
@Check('CHK_booking_amounts_non_negative', '"paid_amount" >= 0 AND "total_amount" >= 0')
@Check('CHK_booking_paid_lte_total', '"paid_amount" <= "total_amount"')
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'property_id', type: 'uuid', nullable: true })
  propertyId: string | null;

  @Column({ name: 'public_idempotency_key', type: 'varchar', length: 64, nullable: true, unique: true })
  publicIdempotencyKey: string | null;

  @Column({ name: 'hold_expires_at', type: 'timestamptz', nullable: true })
  holdExpiresAt: Date | null;

  @Index('bookings_guest_account_idx')
  @Column({ name: 'guest_account_id', type: 'uuid', nullable: true })
  guestAccountId: string | null;

  @ManyToOne(() => GuestAccount, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'guest_account_id' })
  guestAccount: GuestAccount | null;

  @ManyToOne(() => Guest, { eager: true })
  @JoinColumn({ name: 'guest_id' })
  guest: Guest;

  @Column({ name: 'guest_id' })
  guestId: string;

  @ManyToOne(() => Room, { eager: true })
  @JoinColumn({ name: 'room_id' })
  room: Room;

  @Column({ name: 'room_id' })
  roomId: string;

  @OneToMany(() => Payment, payment => payment.booking)
  payments: Payment[];

  @Column({ nullable: true })
  createdBy: string;

  @Column({ type: 'date' })
  checkInDate: Date;

  @Column({ type: 'date' })
  checkOutDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  actualCheckInTime: Date;

  @Column({ type: 'timestamp', nullable: true })
  actualCheckOutTime: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  roomRate: string;

  @Column({ type: 'int' })
  numberOfNights: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  taxAmount: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  discountAmount: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  totalAmount: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  paidAmount: string;

  @Column({
    type: 'enum',
    enum: BookingStatus,
    default: BookingStatus.PENDING,
  })
  status: BookingStatus;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  paymentStatus: PaymentStatus;

  @Column({ default: 1 })
  numberOfGuests: number;

  @Column({ type: 'text', nullable: true })
  specialRequests: string | null;

  @Column({ type: 'text', nullable: true })
  internalNotes: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  bookingSource: string | null;

  @Column({ nullable: true, unique: true })
  confirmationNumber: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
