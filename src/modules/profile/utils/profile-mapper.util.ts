import type {
  RoleSystem,
  SystemPermission,
} from '@common/constants/permissions.constant.js';
import type { TimeOffType } from '@modules/staff/entities/staff-time-off.entity.js';
import type { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import type { ProfileResponseDto } from '../dtos/profile-response.dto.js';
import type { ProfileHeadquarterItem } from '../repositories/profile.repository.js';

// Mapea el perfil del colaborador autenticado junto con organización, sedes y permisos a ProfileResponseDto.
export function mapStaffToProfileResponseDto(params: {
  staff: StaffEntity;
  role: RoleSystem;
  organizationName: string;
  headquarters: readonly ProfileHeadquarterItem[];
  permissions: SystemPermission[];
  effectiveStatus?: string;
  currentTimeOff?: TimeOffType | null;
}): ProfileResponseDto {
  const {
    staff,
    role,
    organizationName,
    headquarters,
    permissions,
    effectiveStatus,
    currentTimeOff,
  } = params;

  return {
    id: staff.id,
    idOrganization: staff.organizationId,
    organizationName,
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
    idHeadquarters: headquarters.map((hq) => hq.id),
    headquartersNames: headquarters.map((hq) => hq.name),
    permissions,
    emergencyContactName: staff.emergencyContactName,
    emergencyContactPhone: staff.emergencyContactPhone,
    street: staff.street,
    city: staff.city,
    state: staff.state,
    zipCode: staff.zipCode,
    countryCode: staff.countryCode,
    createdAt: staff.createdAt.toISOString(),
    updatedAt: staff.updatedAt.toISOString(),
  };
}
