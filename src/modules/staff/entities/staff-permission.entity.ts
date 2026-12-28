import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'staff_permissions' })
@Index('idx_staff_permissions_permission', ['permissionId'])
@Index('idx_staff_permissions_org_staff', ['organizationId', 'staffId'])
export class StaffPermissionEntity {
  @PrimaryColumn({ name: 'staff_id', type: 'char', length: 36 })
  staffId: string;

  @PrimaryColumn({ name: 'permission_id', type: 'smallint', unsigned: true })
  permissionId: number;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'is_granted', type: 'boolean' })
  isGranted: boolean;
}
