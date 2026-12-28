import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('api_rate_limits')
export class ApiRateLimit {
  @PrimaryColumn({ name: 'bucket', type: 'varchar', length: 120 })
  bucket: string;

  @Column({ type: 'int', default: 0 })
  hits: number;

  @Index('api_rate_limits_reset_idx')
  @Column({ name: 'reset_at', type: 'timestamptz' })
  resetAt: Date;
}
