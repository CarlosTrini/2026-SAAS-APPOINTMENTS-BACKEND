import type { RoleSystem } from '../constants/permissions.constant.js';

export interface JwtPayload {
  sub: string;
  organizationId: string;
  role: RoleSystem;
  email: string;
}
