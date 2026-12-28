import type {
  RoleSystem,
  SystemPermission,
} from '@common/constants/permissions.constant.js';
import {
  mapRowsToDaySchedules,
  type ScheduleSlotRow,
} from '@common/utils/schedule-mapper.util.js';
import type { StaffResponseDto } from '../dtos/staff-response.dto.js';
import type { StaffTimeOffResponseDto } from '../dtos/staff-time-off-response.dto.js';
import type { StaffTimeOffEntity, TimeOffType } from '../entities/staff-time-off.entity.js';
import type { StaffWorkingHourEntity } from '../entities/staff-working-hour.entity.js';
import type { StaffEntity } from '../entities/staff.entity.js';

function deduplicateWorkingHours(
  hours: readonly StaffWorkingHourEntity[],
): ScheduleSlotRow[] {
  const seen = new Set<string>();
  const uniqueRows: ScheduleSlotRow[] = [];

  for (const hour of hours) {
    const key = `${String(hour.dayOfWeek)}|${hour.startTime}|${hour.endTime}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueRows.push({
        dayOfWeek: hour.dayOfWeek,
        startTime: hour.startTime,
        endTime: hour.endTime,
      });
    }
  }

  return uniqueRows;
}

// Mapea un colaborador con sus sedes, permisos, horarios y estado efectivo a StaffResponseDto (sin passwordHash).
export function mapStaffToResponseDto(params: {
  staff: StaffEntity;
  role: RoleSystem;
  idHeadquarters: string[];
  permissions: SystemPermission[];
  workingHours: readonly StaffWorkingHourEntity[];
  effectiveStatus?: string;
  currentTimeOff?: TimeOffType | null;
}): StaffResponseDto {
  const {
    staff,
    role,
    idHeadquarters,
    permissions,
    workingHours,
    effectiveStatus,
    currentTimeOff,
  } = params;

  return {
    id: staff.id,
    idOrganization: staff.organizationId,
    name: staff.firstName,
    lastName: staff.lastName,
    email: staff.email,
    phone: staff.phone,
    role,
    status: staff.status,
    effectiveStatus: effectiveStatus ?? staff.status,
    currentTimeOff: currentTimeOff ?? null,
    jobPosition: staff.jobPosition,
    imageUrl: staff.imageUrl,
    emailVerified: staff.emailVerifiedAt !== null,
    lastSignInAt: staff.lastSignInAt ? staff.lastSignInAt.toISOString() : null,
    idHeadquarters,
    permissions,
    schedules: mapRowsToDaySchedules(deduplicateWorkingHours(workingHours)),
    emergencyContactName: staff.emergencyContactName,
    emergencyContactPhone: staff.emergencyContactPhone,
    street: staff.street,
    city: staff.city,
    state: staff.state,
    zipCode: staff.zipCode,
    countryCode: staff.countryCode,
    hiredAt: staff.hiredAt,
    terminatedAt: staff.terminatedAt,
    createdAt: staff.createdAt.toISOString(),
    updatedAt: staff.updatedAt.toISOString(),
  };
}

// Mapea una ausencia de staff_time_off al DTO de respuesta en camelCase.
export function mapStaffTimeOffToResponseDto(
  entity: StaffTimeOffEntity,
): StaffTimeOffResponseDto {
  return {
    id: entity.id,
    idOrganization: entity.organizationId,
    idStaff: entity.staffId,
    type: entity.type,
    startsAt: entity.startsAt.toISOString(),
    endsAt: entity.endsAt.toISOString(),
    reason: entity.reason,
    approvedByStaffId: entity.approvedByStaffId,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
