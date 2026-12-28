import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { RoleSystem } from '@common/constants/permissions.constant.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { StaffResponseDto } from '../dtos/staff-response.dto.js';
import { StaffRepository } from '../repositories/staff.repository.js';
import { mapStaffToResponseDto } from '../utils/staff-mapper.util.js';

@Injectable()
export class GetStaffByIdService {
  private readonly logger = new Logger(GetStaffByIdService.name);

  constructor(private readonly staffRepository: StaffRepository) {}

  // Retorna el detalle completo de un colaborador de la organización enriquecido con sedes, horarios y permisos.
  async execute(user: JwtPayload, staffId: string): Promise<StaffResponseDto> {
    const staff = await this.staffRepository.findActiveByIdAndOrganization(
      staffId,
      user.organizationId,
    );

    if (!staff) {
      throw new NotFoundException('Colaborador no encontrado');
    }

    const [hqLinks, workingHours, effectivePerms, currentStatuses] =
      await Promise.all([
        this.staffRepository.findHeadquartersByStaffIds(
          [staff.id],
          user.organizationId,
        ),
        this.staffRepository.findWorkingHoursByStaffIds(
          [staff.id],
          user.organizationId,
        ),
        this.staffRepository.findEffectivePermissionsByStaffIds(
          [staff.id],
          user.organizationId,
        ),
        this.staffRepository.findCurrentStatusesByStaffIds(
          [staff.id],
          user.organizationId,
        ),
      ]);

    const statusInfo = currentStatuses[0];

    this.logger.debug(`Loaded staff detail ${staff.id}`);

    return mapStaffToResponseDto({
      staff,
      role: (staff.role?.code as RoleSystem | undefined) ?? 'employee',
      idHeadquarters: hqLinks.map((link) => link.headquarterId),
      permissions: effectivePerms.map((row) => row.code),
      workingHours,
      effectiveStatus: statusInfo?.effectiveStatus ?? staff.status,
      currentTimeOff: statusInfo?.currentTimeOff ?? null,
    });
  }
}
