import { Injectable, Logger } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { AppointmentMetricsResponseDto } from '../dtos/appointment-response.dto.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';

@Injectable()
export class GetAppointmentMetricsService {
  private readonly logger = new Logger(GetAppointmentMetricsService.name);

  constructor(private readonly appointmentRepository: AppointmentRepository) {}

  // Calcula métricas de citas e ingresos restringiendo a las sedes asignadas si el usuario no es owner/administrator.
  async execute(
    user: JwtPayload,
    idHeadquarter?: string,
  ): Promise<AppointmentMetricsResponseDto> {
    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    let allowedHeadquarterIds: string[] | undefined;
    if (!isOrgWideAdmin) {
      allowedHeadquarterIds =
        await this.appointmentRepository.findAssignedHeadquarterIdsForStaff(
          user.sub,
          user.organizationId,
        );

      if (idHeadquarter && !allowedHeadquarterIds.includes(idHeadquarter)) {
        return this.appointmentRepository.getOrganizationMetrics(
          user.organizationId,
          idHeadquarter,
          [],
        );
      }
    }

    const metrics = await this.appointmentRepository.getOrganizationMetrics(
      user.organizationId,
      idHeadquarter,
      allowedHeadquarterIds,
    );

    this.logger.debug(
      `Computed appointment metrics for org ${user.organizationId}: total=${String(metrics.total)}`,
    );

    return metrics;
  }
}
