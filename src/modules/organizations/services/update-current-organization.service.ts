import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { OrganizationResponseDto } from '../dtos/organization-response.dto.js';
import type { UpdateOrganizationDto } from '../dtos/update-organization.dto.js';
import { OrganizationRepository } from '../repositories/organization.repository.js';
import { mapOrganizationToResponseDto } from '../utils/organization-mapper.util.js';

@Injectable()
export class UpdateCurrentOrganizationService {
  private readonly logger = new Logger(UpdateCurrentOrganizationService.name);

  constructor(
    private readonly organizationRepository: OrganizationRepository,
  ) {}

  // Actualiza los datos fiscales, de contacto y configuración regional de la organización del tenant actual.
  async execute(
    organizationId: string,
    dto: UpdateOrganizationDto,
  ): Promise<OrganizationResponseDto> {
    const updated = await this.organizationRepository.updateActiveById(
      organizationId,
      {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.legalName !== undefined && { legalName: dto.legalName }),
        ...(dto.taxId !== undefined && { taxId: dto.taxId }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.logoUrl !== undefined && { logoUrl: dto.logoUrl }),
        ...(dto.defaultCurrency !== undefined && {
          defaultCurrency: dto.defaultCurrency,
        }),
        ...(dto.defaultTimezone !== undefined && {
          defaultTimezone: dto.defaultTimezone,
        }),
        ...(dto.countryCode !== undefined && { countryCode: dto.countryCode }),
      },
    );

    if (!updated) {
      this.logger.warn(
        `Cannot update organization ${organizationId}: not found`,
      );
      throw new NotFoundException('Organización no encontrada');
    }

    this.logger.log(`Updated organization ${organizationId}`);

    return mapOrganizationToResponseDto(updated);
  }
}
