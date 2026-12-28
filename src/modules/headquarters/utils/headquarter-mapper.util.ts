import { randomBytes } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import {
  type DaySchedule,
  mapRowsToDaySchedules,
} from '@common/utils/schedule-mapper.util.js';
import type { HeadquarterClosureResponseDto } from '../dtos/headquarter-closure-response.dto.js';
import type { HeadquarterResponseDto } from '../dtos/headquarter-response.dto.js';
import type { HeadquarterBusinessHourEntity } from '../entities/headquarter-business-hour.entity.js';
import type { HeadquarterClosureEntity } from '../entities/headquarter-closure.entity.js';
import type { HeadquarterEntity } from '../entities/headquarter.entity.js';

export const DEFAULT_HEADQUARTER_SCHEDULES: readonly DaySchedule[] = [
  {
    dayOfWeek: 'monday',
    isActive: true,
    startTime: '09:00',
    endTime: '18:00',
    breakStartTime: '14:00',
    breakEndTime: '15:00',
  },
  {
    dayOfWeek: 'tuesday',
    isActive: true,
    startTime: '09:00',
    endTime: '18:00',
    breakStartTime: '14:00',
    breakEndTime: '15:00',
  },
  {
    dayOfWeek: 'wednesday',
    isActive: true,
    startTime: '09:00',
    endTime: '18:00',
    breakStartTime: '14:00',
    breakEndTime: '15:00',
  },
  {
    dayOfWeek: 'thursday',
    isActive: true,
    startTime: '09:00',
    endTime: '18:00',
    breakStartTime: '14:00',
    breakEndTime: '15:00',
  },
  {
    dayOfWeek: 'friday',
    isActive: true,
    startTime: '09:00',
    endTime: '18:00',
    breakStartTime: '14:00',
    breakEndTime: '15:00',
  },
  {
    dayOfWeek: 'saturday',
    isActive: true,
    startTime: '09:00',
    endTime: '18:00',
    breakStartTime: '14:00',
    breakEndTime: '15:00',
  },
  {
    dayOfWeek: 'sunday',
    isActive: false,
    startTime: '09:00',
    endTime: '18:00',
  },
];

// Genera un slug URL-friendly a partir del nombre de una sede.
export function slugifyHeadquarterName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);

  return base || 'headquarter';
}

// Añade un sufijo aleatorio cuando el slug base de una sede ya existe en la organización.
export function buildUniqueHeadquarterSlug(baseSlug: string): string {
  const suffix = randomBytes(3).toString('hex');
  return `${baseSlug.slice(0, 110)}-${suffix}`;
}

// Valida coherencia de horarios diarios (endTime > startTime y rango válido de receso si existe).
export function validateDaySchedules(schedules: readonly DaySchedule[]): void {
  for (const schedule of schedules) {
    if (!schedule.isActive) {
      continue;
    }

    if (schedule.endTime <= schedule.startTime) {
      throw new BadRequestException(
        `Horario inválido para ${schedule.dayOfWeek}: la hora de fin debe ser posterior a la hora de inicio`,
      );
    }

    const hasBreakStart = Boolean(schedule.breakStartTime);
    const hasBreakEnd = Boolean(schedule.breakEndTime);

    if (hasBreakStart !== hasBreakEnd) {
      throw new BadRequestException(
        `Horario inválido para ${schedule.dayOfWeek}: debes indicar tanto breakStartTime como breakEndTime para definir un receso`,
      );
    }

    if (schedule.breakStartTime && schedule.breakEndTime) {
      if (
        schedule.breakStartTime <= schedule.startTime ||
        schedule.breakEndTime <= schedule.breakStartTime ||
        schedule.breakEndTime >= schedule.endTime
      ) {
        throw new BadRequestException(
          `Rango de receso inválido para ${schedule.dayOfWeek}: se requiere startTime < breakStartTime < breakEndTime < endTime`,
        );
      }
    }
  }
}

// Mapea una sede y sus franjas de headquarter_business_hours a HeadquarterResponseDto en camelCase.
export function mapHeadquarterToResponseDto(
  entity: HeadquarterEntity,
  businessHours: readonly HeadquarterBusinessHourEntity[],
): HeadquarterResponseDto {
  const schedules = mapRowsToDaySchedules(
    businessHours.map((hour) => ({
      dayOfWeek: hour.dayOfWeek,
      startTime: hour.startTime,
      endTime: hour.endTime,
    })),
  );

  return {
    id: entity.id,
    idOrganization: entity.organizationId,
    name: entity.name,
    slug: entity.slug,
    isMain: entity.isMain,
    status: entity.status,
    timezone: entity.timezone,
    email: entity.email,
    phone: entity.phone,
    whatsapp: entity.whatsapp,
    imageUrl: entity.imageUrl,
    street: entity.street,
    extNumber: entity.extNumber,
    intNumber: entity.intNumber,
    neighborhood: entity.neighborhood,
    city: entity.city,
    state: entity.state,
    zipCode: entity.zipCode,
    countryCode: entity.countryCode,
    latitude: entity.latitude !== null ? Number(entity.latitude) : null,
    longitude: entity.longitude !== null ? Number(entity.longitude) : null,
    schedules,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

// Mapea una entidad HeadquarterClosureEntity al DTO de respuesta en camelCase.
export function mapHeadquarterClosureToResponseDto(
  entity: HeadquarterClosureEntity,
): HeadquarterClosureResponseDto {
  return {
    id: entity.id,
    idOrganization: entity.organizationId,
    idHeadquarter: entity.headquarterId,
    startsAt: entity.startsAt.toISOString(),
    endsAt: entity.endsAt.toISOString(),
    reason: entity.reason,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
