import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import type { SystemPermission } from '../constants/permissions.constant.js';
import { PERMISSIONS_KEY } from '../decorators/require-permissions.decorator.js';
import type { JwtPayload } from '../types/jwt-payload.js';

interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

interface EffectivePermissionRow {
  code: string;
}

// Verifica los permisos efectivos del colaborador en v_staff_effective_permissions según @RequirePermissions().
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly dataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<
      SystemPermission[] | undefined
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('Se requiere autenticación');
    }

    const rows: EffectivePermissionRow[] = await this.dataSource.query(
      'SELECT code FROM v_staff_effective_permissions WHERE staff_id = ? AND organization_id = ?',
      [user.sub, user.organizationId],
    );

    const grantedPermissions = new Set(rows.map((row) => row.code));
    const hasAllPermissions = requiredPermissions.every((permission) =>
      grantedPermissions.has(permission),
    );

    if (!hasAllPermissions) {
      throw new ForbiddenException(
        'No tienes permisos suficientes para realizar esta acción',
      );
    }

    return true;
  }
}
