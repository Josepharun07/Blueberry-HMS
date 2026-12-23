import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('package_redemptions')
@Index(['bookingPackageId', 'kind', 'refId'])
export class PackageRedemption extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'booking_package_id', type: 'uuid' })
  bookingPackageId: string;

  @Column({ type: 'varchar', length: 20 })
  kind: 'SPA' | 'ACTIVITY';

  @Column({ name: 'ref_id', type: 'uuid' })
  refId: string;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId: string;
}
