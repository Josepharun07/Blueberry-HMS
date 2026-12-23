import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum LockAction {
  ENCODE = 'ENCODE',
  REVOKE = 'REVOKE',
}

export enum LockJobStatus {
  QUEUED = 'QUEUED',
  DONE = 'DONE',
  FAILED = 'FAILED',
}

@Entity('lock_jobs')
@Index(['propertyId', 'status'])
export class LockJob extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId: string;

  @Column({ name: 'room_id', type: 'uuid' })
  roomId: string;

  @Column({ type: 'varchar', length: 20 })
  action: LockAction;

  @Column({ type: 'varchar', length: 20, default: LockJobStatus.QUEUED })
  status: LockJobStatus;

  @Column({ type: 'varchar', length: 200, nullable: true })
  detail: string | null;
}
