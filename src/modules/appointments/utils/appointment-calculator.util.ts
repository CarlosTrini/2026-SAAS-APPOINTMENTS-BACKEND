import { BadRequestException } from '@nestjs/common';
import type { AppointmentItemDto } from '../dtos/appointment-item.dto.js';
import type { ServiceCatalogSnapshotRow } from '../repositories/appointment.repository.js';

export interface ResolvedAppointmentItemSnapshot {
  serviceId: string;
  serviceName: string;
  quantity: number;
  unitPrice: number;
  unitDurationMinutes: number;
  discountPercent: number;
}

// Valida que startAt sea válido y que endAt (si no es null) sea estrictamente posterior a startAt.
export function validateAppointmentTimeRange(
  startAt: Date,
  endAt: Date | null,
): void {
  if (Number.isNaN(startAt.getTime())) {
    throw new BadRequestException('Invalid startAt timestamp');
  }

  if (endAt !== null) {
    if (Number.isNaN(endAt.getTime())) {
      throw new BadRequestException('Invalid endAt timestamp');
    }
    if (endAt <= startAt) {
      throw new BadRequestException('endAt must be greater than startAt');
    }
  }
}

// Resuelve el snapshot inmutable de servicios de una cita aplicando priceOverride por sede y evitando duplicados.
export function resolveAppointmentItemSnapshots(
  items: readonly AppointmentItemDto[],
  catalogServices: readonly ServiceCatalogSnapshotRow[],
): ResolvedAppointmentItemSnapshot[] {
  if (items.length === 0) {
    throw new BadRequestException(
      'An appointment must include at least one service item',
    );
  }

  const seenServiceIds = new Set<string>();
  const catalogById = new Map<string, ServiceCatalogSnapshotRow>(
    catalogServices.map((srv) => [srv.id, srv]),
  );

  const resolved: ResolvedAppointmentItemSnapshot[] = [];

  for (const item of items) {
    if (seenServiceIds.has(item.idService)) {
      throw new BadRequestException(
        `Duplicate service ${item.idService} in appointment items; increase quantity instead`,
      );
    }
    seenServiceIds.add(item.idService);

    const catalog = catalogById.get(item.idService);
    if (!catalog) {
      throw new BadRequestException(
        `Service ${item.idService} does not exist in your organization`,
      );
    }

    const quantity = item.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      throw new BadRequestException(
        'Item quantity must be an integer between 1 and 100',
      );
    }

    const discountPercent = item.discountPercent ?? catalog.discountPercent;
    if (
      !Number.isFinite(discountPercent) ||
      discountPercent < 0 ||
      discountPercent > 100
    ) {
      throw new BadRequestException(
        'Item discountPercent must be between 0 and 100',
      );
    }

    const unitPrice = catalog.priceOverride ?? catalog.price;

    resolved.push({
      serviceId: catalog.id,
      serviceName: catalog.name,
      quantity,
      unitPrice: Math.round(unitPrice * 100) / 100,
      unitDurationMinutes: catalog.durationMinutes,
      discountPercent: Math.round(discountPercent * 100) / 100,
    });
  }

  return resolved;
}
