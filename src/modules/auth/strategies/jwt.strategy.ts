import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  SYSTEM_ROLES,
  type RoleSystem,
} from '@common/constants/permissions.constant.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { EnvConfig } from '@config/env.schema.js';

export const AUTH_COOKIE_NAME = 'auth_token';

function extractJwtFromCookie(req: Request): string | null {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const token = cookies?.[AUTH_COOKIE_NAME];
  return typeof token === 'string' && token.length > 0 ? token : null;
}

// Estrategia Passport JWT que extrae el token del header Bearer o cookie auth_token y valida su payload.
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService<EnvConfig, true>) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        extractJwtFromCookie,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_SECRET', { infer: true }),
    });
  }

  validate(payload: Partial<JwtPayload>): JwtPayload {
    if (
      !payload.sub ||
      !payload.organizationId ||
      !payload.email ||
      !payload.role ||
      !(SYSTEM_ROLES as readonly string[]).includes(payload.role)
    ) {
      throw new UnauthorizedException('Token de autenticación inválido');
    }

    return {
      sub: payload.sub,
      organizationId: payload.organizationId,
      role: payload.role as RoleSystem,
      email: payload.email,
    };
  }
}
