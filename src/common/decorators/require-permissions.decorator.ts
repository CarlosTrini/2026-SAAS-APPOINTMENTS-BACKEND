import { SetMetadata } from '@nestjs/common';
import type { SystemPermission } from '../constants/permissions.constant.js';

export const PERMISSIONS_KEY = 'permissions';

// Declara los permisos RBAC obligatorios para acceder a un endpoint protegido por PermissionsGuard.
export const RequirePermissions = (...permissions: SystemPermission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
