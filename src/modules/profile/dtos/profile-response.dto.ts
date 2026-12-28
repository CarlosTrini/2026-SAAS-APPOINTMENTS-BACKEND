import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  RoleSystem,
  SystemPermission,
} from '@common/constants/permissions.constant.js';
import type { TimeOffType } from '@modules/staff/entities/staff-time-off.entity.js';
import type { StaffStatus } from '@modules/staff/entities/staff.entity.js';

export class ProfileResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty({ example: 'Clínica Dental Sonrisa' })
  organizationName: string;

  @ApiProperty({ example: 'Ana' })
  name: string;

  @ApiProperty({ example: 'García' })
  lastName: string;

  @ApiProperty({ example: 'ana.garcia@clinica.com' })
  email: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone: string | null;

  @ApiProperty({ enum: ['owner', 'administrator', 'employee', 'receptionist'] })
  role: RoleSystem;

  @ApiProperty({
    enum: ['pending', 'active', 'inactive', 'suspended', 'terminated'],
  })
  status: StaffStatus;

  @ApiProperty({ example: 'active' })
  effectiveStatus: string;

  @ApiPropertyOptional({
    enum: ['vacation', 'sick', 'leave', 'day_off', 'training', 'other'],
    nullable: true,
  })
  currentTimeOff: TimeOffType | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  jobPosition: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  emailVerified: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  lastSignInAt: string | null;

  @ApiProperty({ type: [String] })
  idHeadquarters: string[];

  @ApiProperty({ type: [String] })
  headquartersNames: string[];

  @ApiProperty({ type: [String] })
  permissions: SystemPermission[];

  @ApiPropertyOptional({ type: String, nullable: true })
  emergencyContactName: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  emergencyContactPhone: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  street: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  city: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  state: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  zipCode: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  countryCode: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class VerifyEmailRequestResponseDto {
  @ApiProperty({ example: 'Verification email instructions have been sent' })
  message: string;
}
