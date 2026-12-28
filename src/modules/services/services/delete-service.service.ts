import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { ServiceRepository } from '../repositories/service.repository.js';

@Injectable()
export class DeleteServiceService {
  private readonly logger = new Logger(DeleteServiceService.name);

  constructor(private readonly serviceRepository: ServiceRepository) {}

  // Aplica soft-delete a un servicio perteneciente a la organización del usuario autenticado.
  async execute(user: JwtPayload, serviceId: string): Promise<void> {
    const existing = await this.serviceRepository.findActiveByIdAndOrganization(
      serviceId,
      user.organizationId,
    );

    if (!existing) {
      throw new NotFoundException('Servicio no encontrado');
    }

    await this.serviceRepository.softDeleteByIdAndOrganization(
      existing.id,
      user.organizationId,
    );

    this.logger.log(
      `Soft-deleted service ${existing.id} in organization ${user.organizationId}`,
    );
  }
}
