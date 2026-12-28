import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'service_headquarters' })
@Index('idx_service_hq_headquarter', ['headquarterId'])
@Index('idx_service_hq_org_service', ['organizationId', 'serviceId'])
export class ServiceHeadquarterEntity {
  @PrimaryColumn({ name: 'service_id', type: 'char', length: 36 })
  serviceId: string;

  @PrimaryColumn({ name: 'headquarter_id', type: 'char', length: 36 })
  headquarterId: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({
    name: 'price_override',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  priceOverride: string | null;

  @Column({ name: 'is_available', type: 'boolean', default: true })
  isAvailable: boolean;
}
