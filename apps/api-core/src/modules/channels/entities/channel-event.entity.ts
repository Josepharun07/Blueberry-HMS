import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('channel_events')
@Index(['propertyId', 'channel', 'externalId'], { unique: true })
export class ChannelEvent extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'varchar', length: 40 })
  channel: string;

  @Column({ name: 'external_id', type: 'varchar', length: 80 })
  externalId: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId: string | null;

  @Column({ name: 'payload_hash', type: 'varchar', length: 64 })
  payloadHash: string;

  @Column({ type: 'varchar', length: 20 })
  status: string;
}
