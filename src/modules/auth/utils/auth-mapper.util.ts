import { randomBytes } from 'node:crypto';
import type {
  RoleSystem,
  SystemPermission,
} from '@common/constants/permissions.constant.js';
import type { DaySchedule } from '@common/utils/schedule-mapper.util.js';
import type { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import type { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import type { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import type {
  HeadquarterSummaryDto,
  OrganizationSummaryDto,
  UserSystemDto,
} from '../dtos/auth-response.dto.js';

export const DEFAULT_REGISTRATION_SCHEDULES: readonly DaySchedule[] = [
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

// Normaliza un texto a slug URL-friendly en minúsculas y sin acentos.
export function slugify(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);

  return base || 'org';
}

// Agrega un sufijo hexadecimal corto para evitar colisiones de slug único.
export function buildUniqueSlug(baseSlug: string): string {
  const suffix = randomBytes(3).toString('hex');
  return `${baseSlug.slice(0, 110)}-${suffix}`;
}

// Mapea una entidad Staff a UserSystemDto en camelCase sin exponer jamás passwordHash.
export function mapStaffToUserSystemDto(params: {
  staff: StaffEntity;
  role: RoleSystem;
  idHeadquarters: string[];
  permissions: SystemPermission[];
  token: string;
}): UserSystemDto {
  const { staff, role, idHeadquarters, permissions, token } = params;

  return {
    id: staff.id,
    idOrganization: staff.organizationId,
    idHeadquarters,
    name: staff.firstName,
    lastName: staff.lastName,
    email: staff.email,
    phone: staff.phone,
    jobPosition: staff.jobPosition,
    imageUrl: staff.imageUrl,
    role,
    status: staff.status,
    emailVerified: staff.emailVerifiedAt !== null,
    lastSignInAt: staff.lastSignInAt ? staff.lastSignInAt.toISOString() : null,
    permissions,
    token,
  };
}

// Mapea una entidad Organization al resumen JSON usado en respuestas de autenticación.
export function mapOrganizationToSummaryDto(
  org: OrganizationEntity,
): OrganizationSummaryDto {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    legalName: org.legalName,
    taxId: org.taxId,
    email: org.email,
    phone: org.phone,
    logoUrl: org.logoUrl,
    defaultCurrency: org.defaultCurrency,
    defaultTimezone: org.defaultTimezone,
    countryCode: org.countryCode,
    status: org.status,
  };
}

// Mapea una entidad Headquarter al resumen JSON retornado tras el registro SaaS.
export function mapHeadquarterToSummaryDto(
  hq: HeadquarterEntity,
): HeadquarterSummaryDto {
  return {
    id: hq.id,
    idOrganization: hq.organizationId,
    name: hq.name,
    slug: hq.slug,
    isMain: hq.isMain,
    status: hq.status,
    timezone: hq.timezone,
    street: hq.street,
    city: hq.city,
    state: hq.state,
    zipCode: hq.zipCode,
    countryCode: hq.countryCode,
  };
}
