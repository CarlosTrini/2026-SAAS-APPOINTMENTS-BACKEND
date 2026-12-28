import { Injectable, Logger } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ServiceMetricsResponseDto } from '../dtos/service-response.dto.js';
import { ServiceRepository } from '../repositories/service.repository.js';

@Injectable()
export class GetServiceMetricsService {
  private readonly logger = new Logger(GetServiceMetricsService.name);

  constructor(private readonly serviceRepository: ServiceRepository) {}

  // Calcula métricas agregadas del catálogo de servicios (disponibilidad, precio/duración promedio y por categoría).
  async execute(user: JwtPayload): Promise<ServiceMetricsResponseDto> {
    const metrics = await this.serviceRepository.getOrganizationMetrics(
      user.organizationId,
    );

    this.logger.debug(
      `Computed service metrics for org ${user.organizationId}: total=${String(metrics.total)}`,
    );

    return metrics;
  }
}
