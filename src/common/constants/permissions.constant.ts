export const SYSTEM_PERMISSIONS = [
  'dashboard:read',
  'organization:read',
  'organization:update',
  'clients:read',
  'clients:create',
  'clients:update',
  'clients:delete',
  'appointments:read',
  'appointments:create',
  'appointments:update',
  'appointments:delete',
  'staff:read',
  'staff:create',
  'staff:update',
  'staff:delete',
  'headquarters:read',
  'headquarters:create',
  'headquarters:update',
  'headquarters:delete',
  'services:read',
  'services:create',
  'services:update',
  'services:delete',
] as const;

export type SystemPermission = (typeof SYSTEM_PERMISSIONS)[number];

export const SYSTEM_ROLES = [
  'owner',
  'administrator',
  'employee',
  'receptionist',
] as const;

export type RoleSystem = (typeof SYSTEM_ROLES)[number];
