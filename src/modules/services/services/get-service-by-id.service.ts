import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ServiceResponseDto } from '../dtos/service-response.dto.js';
import { ServiceRepository } from '../repositories/service.repository.js';
import { mapServiceToResponseDto } from '../utils/service-mapper.util.js';

@Injectable()
export class GetServiceByIdService {
  private readonly logger = new Logger(GetServiceByIdService.name);

  constructor(private readonly serviceRepository: ServiceRepository) {}

  // Obtiene el detalle de un servicio activo de la organización con sus sedes, priceOverrides y especialistas.
  async execute(
    user: JwtPayload,
    serviceId: string,
  ): Promise<ServiceResponseDto> {
    const service = await this.serviceRepository.findActiveByIdAndOrganization(
      serviceId,
      user.organizationId,
    );

    if (!service) {
      throw new NotFoundException('Servicio no encontrado');
    }

    const [headquarters, staff] = await Promise.all([
      this.serviceRepository.findServiceHeadquartersByServiceIds(
        [service.id],
        user.organizationId,
      ),
      this.serviceRepository.findServiceStaffByServiceIds(
        [service.id],
        user.organizationId,
      ),
    ]);

    this.logger.debug(`Loaded service ${service.id}`);

    return mapServiceToResponseDto({
      service,
      headquarters,
      staff,
    });
  }
}
