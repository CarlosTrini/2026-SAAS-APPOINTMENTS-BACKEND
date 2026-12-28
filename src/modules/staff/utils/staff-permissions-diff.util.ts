import type { SystemPermission } from '@common/constants/permissions.constant.js';

export interface StaffPermissionOverride {
  permission: SystemPermission;
  isGranted: boolean;
}

/**
 * Computes minimal staff_permissions overrides relative to the base role permissions:
 * - In desired but not in role => isGranted: true (explicit grant)
 * - In role but not in desired => isGranted: false (explicit revoke)
 * - In both or neither => no override row needed
 */
// Calcula los overrides mínimos (grant/revoke) en staff_permissions comparando los permisos deseados contra el rol base.
export function computePermissionOverrides(
  rolePermissions: readonly SystemPermission[],
  desiredPermissions: readonly SystemPermission[],
): StaffPermissionOverride[] {
  const roleSet = new Set<SystemPermission>(rolePermissions);
  const desiredSet = new Set<SystemPermission>(desiredPermissions);
  const overrides: StaffPermissionOverride[] = [];

  for (const permission of desiredSet) {
    if (!roleSet.has(permission)) {
      overrides.push({ permission, isGranted: true });
    }
  }

  for (const permission of roleSet) {
    if (!desiredSet.has(permission)) {
      overrides.push({ permission, isGranted: false });
    }
  }

  return overrides.sort((a, b) => a.permission.localeCompare(b.permission));
}
