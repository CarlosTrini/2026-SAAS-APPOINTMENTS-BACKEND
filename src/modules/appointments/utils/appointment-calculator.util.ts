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
    throw new BadRequestException('Fecha y hora de inicio (startAt) inválida');
  }

  if (endAt !== null) {
    if (Number.isNaN(endAt.getTime())) {
      throw new BadRequestException('Fecha y hora de fin (endAt) inválida');
    }
    if (endAt <= startAt) {
      throw new BadRequestException(
        'La fecha y hora de fin debe ser posterior a la de inicio',
      );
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
      'Una cita debe incluir al menos un servicio',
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
        `El servicio ${item.idService} está duplicado en la cita; incrementa su cantidad en su lugar`,
      );
    }
    seenServiceIds.add(item.idService);

    const catalog = catalogById.get(item.idService);
    if (!catalog) {
      throw new BadRequestException(
        `El servicio ${item.idService} no existe en tu organización`,
      );
    }

    const quantity = item.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      throw new BadRequestException(
        'La cantidad del servicio debe ser un número entero entre 1 y 100',
      );
    }

    const discountPercent = item.discountPercent ?? catalog.discountPercent;
    if (
      !Number.isFinite(discountPercent) ||
      discountPercent < 0 ||
      discountPercent > 100
    ) {
      throw new BadRequestException(
        'El porcentaje de descuento del servicio debe estar entre 0 y 100',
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
