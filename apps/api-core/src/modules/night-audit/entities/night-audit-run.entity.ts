import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { NightAuditException, NightAuditStatus } from '../night-audit-state';

@Entity('night_audit_runs')
@Index(['propertyId', 'businessDate'], { unique: true })
export class NightAuditRun extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  @Column({ type: 'varchar', length: 32 })
  status: NightAuditStatus;

  @Column({ type: 'jsonb', default: [] })
  exceptions: NightAuditException[];

  @Column({ name: 'started_by', type: 'uuid' })
  startedBy: string;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}
