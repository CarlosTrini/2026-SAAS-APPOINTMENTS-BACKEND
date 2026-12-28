import { BadRequestException } from '@nestjs/common';
import type { ServiceCategoryResponseDto } from '../dtos/service-category-response.dto.js';
import type { ServiceResponseDto } from '../dtos/service-response.dto.js';
import type { ServiceCategoryEntity } from '../entities/service-category.entity.js';
import type { ServiceHeadquarterEntity } from '../entities/service-headquarter.entity.js';
import type { ServiceStaffEntity } from '../entities/service-staff.entity.js';
import type { ServiceEntity } from '../entities/service.entity.js';

// Redondea un monto monetario a 2 decimales evitando ruido de punto flotante.
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

// Valida reglas de negocio de servicios: precio >= 0, descuento 0..100, duración 5..1440 y priceOverrides válidos.
export function validateServiceBusinessRules(params: {
  price?: number;
  discountPercent?: number;
  durationMinutes?: number;
  priceOverrides?: Record<string, number>;
  allowedHeadquarterIds?: readonly string[];
}): void {
  const {
    price,
    discountPercent,
    durationMinutes,
    priceOverrides,
    allowedHeadquarterIds,
  } = params;

  if (price !== undefined && (!Number.isFinite(price) || price < 0)) {
    throw new BadRequestException(
      'El precio debe ser un número mayor o igual a 0',
    );
  }

  if (
    discountPercent !== undefined &&
    (!Number.isFinite(discountPercent) ||
      discountPercent < 0 ||
      discountPercent > 100)
  ) {
    throw new BadRequestException(
      'El porcentaje de descuento debe estar entre 0 y 100',
    );
  }

  if (
    durationMinutes !== undefined &&
    (!Number.isInteger(durationMinutes) ||
      durationMinutes < 5 ||
      durationMinutes > 1440)
  ) {
    throw new BadRequestException(
      'La duración en minutos debe ser un número entero entre 5 y 1440',
    );
  }

  if (priceOverrides !== undefined) {
    const allowedSet = allowedHeadquarterIds
      ? new Set(allowedHeadquarterIds)
      : null;

    for (const [hqId, overridePrice] of Object.entries(priceOverrides)) {
      if (
        typeof overridePrice !== 'number' ||
        !Number.isFinite(overridePrice) ||
        overridePrice < 0
      ) {
        throw new BadRequestException(
          `Precio personalizado inválido para la sede ${hqId}: debe ser un número mayor o igual a 0`,
        );
      }

      if (allowedSet && !allowedSet.has(hqId)) {
        throw new BadRequestException(
          `La sede ${hqId} con precio personalizado no está asignada a este servicio`,
        );
      }
    }
  }
}

// Mapea una categoría de servicio a su DTO de respuesta en camelCase.
export function mapServiceCategoryToResponseDto(
  entity: ServiceCategoryEntity,
): ServiceCategoryResponseDto {
  return {
    id: entity.id,
    idOrganization: entity.organizationId,
    name: entity.name,
    sortOrder: entity.sortOrder,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

// Mapea un servicio con sus sedes, priceOverrides, especialistas y precio final calculado a ServiceResponseDto.
export function mapServiceToResponseDto(params: {
  service: ServiceEntity;
  headquarters: readonly ServiceHeadquarterEntity[];
  staff: readonly ServiceStaffEntity[];
  categoryName?: string | null;
}): ServiceResponseDto {
  const { service, headquarters, staff, categoryName } = params;

  const price = roundMoney(Number(service.price));
  const discountPercent = roundMoney(Number(service.discountPercent));
  const finalPrice = roundMoney(price * (1 - discountPercent / 100));

  const priceOverrides: Record<string, number> = {};
  for (const link of headquarters) {
    if (link.priceOverride !== null) {
      priceOverrides[link.headquarterId] = roundMoney(
        Number(link.priceOverride),
      );
    }
  }

  return {
    id: service.id,
    idOrganization: service.organizationId,
    categoryId: service.categoryId,
    categoryName: categoryName ?? service.category?.name ?? null,
    name: service.name,
    description: service.description,
    price,
    discountPercent,
    finalPrice,
    durationMinutes: service.durationMinutes,
    imageUrl: service.imageUrl,
    isAvailable: service.isAvailable,
    idHeadquarters: headquarters.map((hq) => hq.headquarterId),
    idStaff: staff.map((st) => st.staffId),
    priceOverrides,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}
