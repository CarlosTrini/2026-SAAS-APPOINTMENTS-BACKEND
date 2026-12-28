import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { StaffTimeOffResponseDto } from '../dtos/staff-time-off-response.dto.js';
import { StaffTimeOffRepository } from '../repositories/staff-time-off.repository.js';
import { StaffRepository } from '../repositories/staff.repository.js';
import { mapStaffTimeOffToResponseDto } from '../utils/staff-mapper.util.js';

@Injectable()
export class GetStaffTimeOffService {
  private readonly logger = new Logger(GetStaffTimeOffService.name);

  constructor(
    private readonly staffRepository: StaffRepository,
    private readonly timeOffRepository: StaffTimeOffRepository,
  ) {}

  // Lista las ausencias registradas de un colaborador perteneciente a la organización actual.
  async execute(
    user: JwtPayload,
    staffId: string,
  ): Promise<StaffTimeOffResponseDto[]> {
    const staff = await this.staffRepository.findActiveByIdAndOrganization(
      staffId,
      user.organizationId,
    );

    if (!staff) {
      throw new NotFoundException('Colaborador no encontrado');
    }

    const rows = await this.timeOffRepository.findByStaff(
      staff.id,
      user.organizationId,
    );

    this.logger.debug(
      `Loaded ${String(rows.length)} time-off records for staff ${staff.id}`,
    );

    return rows.map(mapStaffTimeOffToResponseDto);
  }
}
