import { Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'role_permissions' })
@Index('idx_role_permissions_permission', ['permissionId'])
export class RolePermissionEntity {
  @PrimaryColumn({ name: 'role_id', type: 'char', length: 36 })
  roleId: string;

  @PrimaryColumn({ name: 'permission_id', type: 'smallint', unsigned: true })
  permissionId: number;
}
