import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('activity_bookings')
@Index(['sessionId', 'status'])
export class ActivityBooking extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @Column({ name: 'guest_id', type: 'uuid' })
  guestId: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId: string | null;

  @Column({ name: 'guest_name', type: 'varchar', length: 160 })
  guestName: string;

  @Column({ type: 'int' })
  seats: number;

  @Column({ type: 'varchar', length: 20, default: 'BOOKED' })
  status: string;

  @Column({ name: 'charged_paise', type: 'int', default: 0 })
  chargedPaise: number;

  @Column({ name: 'settlement', type: 'varchar', length: 20, nullable: true })
  settlement: string | null;
}
