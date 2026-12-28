import type { OrganizationResponseDto } from '../dtos/organization-response.dto.js';
import type { OrganizationEntity } from '../entities/organization.entity.js';

// Convierte una entidad OrganizationEntity de MySQL al DTO de respuesta en camelCase.
export function mapOrganizationToResponseDto(
  entity: OrganizationEntity,
): OrganizationResponseDto {
  return {
    id: entity.id,
    name: entity.name,
    slug: entity.slug,
    legalName: entity.legalName,
    taxId: entity.taxId,
    email: entity.email,
    phone: entity.phone,
    logoUrl: entity.logoUrl,
    defaultCurrency: entity.defaultCurrency,
    defaultTimezone: entity.defaultTimezone,
    countryCode: entity.countryCode,
    status: entity.status,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
