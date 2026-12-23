import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('package_inclusions')
@Index(['packageId', 'kind', 'refId'], { unique: true })
export class PackageInclusion extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'package_id', type: 'uuid' })
  packageId: string;

  @Column({ type: 'varchar', length: 20 })
  kind: 'SPA' | 'ACTIVITY';

  @Column({ name: 'ref_id', type: 'uuid' })
  refId: string;

  @Column({ type: 'int' })
  quantity: number;
}
