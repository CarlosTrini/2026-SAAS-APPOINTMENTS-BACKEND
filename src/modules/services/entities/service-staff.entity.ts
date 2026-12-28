import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'service_staff' })
@Index('idx_service_staff_staff', ['staffId'])
@Index('idx_service_staff_org_service', ['organizationId', 'serviceId'])
export class ServiceStaffEntity {
  @PrimaryColumn({ name: 'service_id', type: 'char', length: 36 })
  serviceId: string;

  @PrimaryColumn({ name: 'staff_id', type: 'char', length: 36 })
  staffId: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;
}
