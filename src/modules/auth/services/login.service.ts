import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import {
  SYSTEM_ROLES,
  type RoleSystem,
} from '@common/constants/permissions.constant.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { AuthLoginResponseDto } from '../dtos/auth-response.dto.js';
import type { LoginDto } from '../dtos/login.dto.js';
import { AuthStaffRepository } from '../repositories/auth-staff.repository.js';
import {
  mapOrganizationToSummaryDto,
  mapStaffToUserSystemDto,
} from '../utils/auth-mapper.util.js';

@Injectable()
export class LoginService {
  private readonly logger = new Logger(LoginService.name);

  constructor(
    private readonly authStaffRepository: AuthStaffRepository,
    private readonly jwtService: JwtService,
  ) { }

  // Valida credenciales contra staff activo, resuelve sedes y permisos efectivos y emite el JWT de acceso.
  async execute(dto: LoginDto): Promise<AuthLoginResponseDto> {
    const staff = await this.authStaffRepository.findActiveByEmailWithRole(
      dto.email,
    );

    if (!staff || !staff.passwordHash || staff.status !== 'active') {
      this.logger.warn(`Failed login attempt for email: ${dto.email}`);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      staff.passwordHash,
    );

    if (!isPasswordValid) {
      this.logger.warn(`Invalid password attempt for staffId: ${staff.id}`);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const roleCode = staff.role?.code;
    if (!roleCode || !(SYSTEM_ROLES as readonly string[]).includes(roleCode)) {
      this.logger.error(`Invalid or missing role for staffId: ${staff.id}`);
      throw new UnauthorizedException(
        'Configuración de rol de cuenta inválida',
      );
    }
    const role = roleCode as RoleSystem;

    const organization =
      await this.authStaffRepository.findActiveOrganizationById(
        staff.organizationId,
      );

    if (!organization) {
      this.logger.warn(
        `Login blocked because organization ${staff.organizationId} is not active`,
      );
      throw new UnauthorizedException('La organización no está disponible');
    }

    const signedInAt = new Date();
    await this.authStaffRepository.updateLastSignIn(
      staff.id,
      staff.organizationId,
      signedInAt,
    );
    staff.lastSignInAt = signedInAt;

    const isOrgWideAdmin = role === 'owner' || role === 'administrator';
    const [idHeadquarters, permissions] = await Promise.all([
      isOrgWideAdmin
        ? this.authStaffRepository.findActiveOrganizationHeadquarterIds(
          staff.organizationId,
        )
        : this.authStaffRepository.findAssignedHeadquarterIds(
          staff.id,
          staff.organizationId,
        ),
      this.authStaffRepository.findEffectivePermissions(
        staff.id,
        staff.organizationId,
      ),
    ]);

    const payload: JwtPayload = {
      sub: staff.id,
      organizationId: staff.organizationId,
      role,
      email: staff.email,
    };

    const token = await this.jwtService.signAsync(payload);

    return {
      user: mapStaffToUserSystemDto({
        staff,
        role,
        idHeadquarters,
        permissions,
        token,
      }),
      organization: mapOrganizationToSummaryDto(organization),
    };
  }
}
