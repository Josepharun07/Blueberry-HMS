import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum SpaAppointmentStatus {
  BOOKED = 'BOOKED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

@Entity('spa_appointments')
@Index(['propertyId', 'startsAt'])
export class SpaAppointment extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @Column({ name: 'resource_id', type: 'uuid' })
  resourceId: string;

  @Column({ name: 'guest_id', type: 'uuid' })
  guestId: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId: string | null;

  @Column({ name: 'guest_name', type: 'varchar', length: 160 })
  guestName: string;

  @Column({ name: 'service_name', type: 'varchar', length: 120 })
  serviceName: string;

  @Column({ name: 'resource_name', type: 'varchar', length: 80 })
  resourceName: string;

  @Column({ name: 'starts_at', type: 'timestamptz' })
  startsAt: Date;

  @Column({ name: 'ends_at', type: 'timestamptz' })
  endsAt: Date;

  @Column({ type: 'varchar', length: 20, default: SpaAppointmentStatus.BOOKED })
  status: SpaAppointmentStatus;

  @Column({ name: 'price_paise', type: 'int' })
  pricePaise: number;

  @Column({ name: 'settlement', type: 'varchar', length: 20, nullable: true })
  settlement: string | null;
}
