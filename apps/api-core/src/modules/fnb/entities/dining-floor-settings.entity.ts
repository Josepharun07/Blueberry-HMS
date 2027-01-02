import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { DiningStatusColours } from '../floor-state';

export type { DiningStatusColours };

@Entity('dining_floor_settings')
@Index(['propertyId'], { unique: true })
export class DiningFloorSettings extends BaseEntity {
  @Column({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ type: 'jsonb', default: () => `'["Main room","Patio","Terrace"]'::jsonb` })
  zones: string[];

  @Column({ name: 'status_colours', type: 'jsonb' })
  statusColours: DiningStatusColours;
}
