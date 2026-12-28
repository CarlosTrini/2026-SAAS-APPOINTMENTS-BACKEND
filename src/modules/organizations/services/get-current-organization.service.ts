import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { OrganizationResponseDto } from '../dtos/organization-response.dto.js';
import { OrganizationRepository } from '../repositories/organization.repository.js';
import { mapOrganizationToResponseDto } from '../utils/organization-mapper.util.js';

@Injectable()
export class GetCurrentOrganizationService {
  private readonly logger = new Logger(GetCurrentOrganizationService.name);

  constructor(
    private readonly organizationRepository: OrganizationRepository,
  ) {}

  // Obtiene la organización activa del tenant identificado por organizationId en el JWT.
  async execute(organizationId: string): Promise<OrganizationResponseDto> {
    const organization =
      await this.organizationRepository.findActiveById(organizationId);

    if (!organization) {
      this.logger.warn(`Active organization not found: ${organizationId}`);
      throw new NotFoundException('Organización no encontrada');
    }

    return mapOrganizationToResponseDto(organization);
  }
}
