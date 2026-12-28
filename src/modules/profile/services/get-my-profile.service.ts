import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { RoleSystem } from '@common/constants/permissions.constant.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ProfileResponseDto } from '../dtos/profile-response.dto.js';
import { ProfileRepository } from '../repositories/profile.repository.js';
import { mapStaffToProfileResponseDto } from '../utils/profile-mapper.util.js';

@Injectable()
export class GetMyProfileService {
  private readonly logger = new Logger(GetMyProfileService.name);

  constructor(private readonly profileRepository: ProfileRepository) {}

  // Carga el perfil del colaborador autenticado junto con organización, sedes, estado efectivo y permisos.
  async execute(user: JwtPayload): Promise<ProfileResponseDto> {
    const staff = await this.profileRepository.findActiveProfileById(
      user.organizationId,
      user.sub,
    );

    if (!staff) {
      this.logger.warn(
        `Profile not found for staff ${user.sub} in organization ${user.organizationId}`,
      );
      throw new NotFoundException('Perfil no encontrado');
    }

    const role = (staff.role?.code as RoleSystem | undefined) ?? user.role;

    const [organizationName, headquarters, currentStatus, permissions] =
      await Promise.all([
        this.profileRepository.findOrganizationName(user.organizationId),
        this.profileRepository.findHeadquartersForProfile(
          user.organizationId,
          staff.id,
          role,
        ),
        this.profileRepository.findCurrentStatus(user.organizationId, staff.id),
        this.profileRepository.findEffectivePermissions(
          user.organizationId,
          staff.id,
        ),
      ]);

    return mapStaffToProfileResponseDto({
      staff,
      role,
      organizationName: organizationName ?? '',
      headquarters,
      permissions,
      effectiveStatus: currentStatus?.effectiveStatus ?? staff.status,
      currentTimeOff: currentStatus?.currentTimeOff ?? null,
    });
  }
}
