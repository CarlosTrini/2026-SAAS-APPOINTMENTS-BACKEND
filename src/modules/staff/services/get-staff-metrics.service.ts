import { Injectable, Logger } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { StaffMetricsResponseDto } from '../dtos/staff-response.dto.js';
import { StaffRepository } from '../repositories/staff.repository.js';

@Injectable()
export class GetStaffMetricsService {
  private readonly logger = new Logger(GetStaffMetricsService.name);

  constructor(private readonly staffRepository: StaffRepository) {}

  // Calcula métricas agregadas del personal (total, activos, inactivos, en ausencia y por rol) para la organización.
  async execute(user: JwtPayload): Promise<StaffMetricsResponseDto> {
    const metrics = await this.staffRepository.getOrganizationMetrics(
      user.organizationId,
    );

    this.logger.debug(
      `Computed staff metrics for organization ${user.organizationId}: total=${String(metrics.total)}`,
    );

    return metrics;
  }
}
