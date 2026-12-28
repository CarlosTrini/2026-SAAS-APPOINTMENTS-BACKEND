import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  RoleSystem,
  SystemPermission,
} from '@common/constants/permissions.constant.js';
import type { HeadquarterStatus } from '@modules/headquarters/entities/headquarter.entity.js';
import type { OrganizationStatus } from '@modules/organizations/entities/organization.entity.js';
import type { StaffStatus } from '@modules/staff/entities/staff.entity.js';

export class UserSystemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty({ type: [String] })
  idHeadquarters: string[];

  @ApiProperty({ example: 'Ana' })
  name: string;

  @ApiProperty({ example: 'García' })
  lastName: string;

  @ApiProperty({ example: 'ana.garcia@clinica.com' })
  email: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  jobPosition: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty({ enum: ['owner', 'administrator', 'employee', 'receptionist'] })
  role: RoleSystem;

  @ApiProperty({
    enum: ['pending', 'active', 'inactive', 'suspended', 'terminated'],
  })
  status: StaffStatus;

  @ApiProperty({ example: false })
  emailVerified: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  lastSignInAt: string | null;

  @ApiProperty({ type: [String] })
  permissions: SystemPermission[];

  @ApiProperty({ description: 'JWT access token' })
  token: string;
}

export class OrganizationSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  legalName: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  taxId: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  email: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  logoUrl: string | null;

  @ApiProperty({ example: 'MXN' })
  defaultCurrency: string;

  @ApiProperty({ example: 'America/Mexico_City' })
  defaultTimezone: string;

  @ApiProperty({ example: 'MX' })
  countryCode: string;

  @ApiProperty({ enum: ['trial', 'active', 'suspended', 'cancelled'] })
  status: OrganizationStatus;
}

export class HeadquarterSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  isMain: boolean;

  @ApiProperty({ enum: ['active', 'inactive', 'maintenance'] })
  status: HeadquarterStatus;

  @ApiProperty()
  timezone: string;

  @ApiProperty()
  street: string;

  @ApiProperty()
  city: string;

  @ApiProperty()
  state: string;

  @ApiProperty()
  zipCode: string;

  @ApiProperty()
  countryCode: string;
}

export class AuthLoginResponseDto {
  @ApiProperty({ type: UserSystemDto })
  user: UserSystemDto;

  @ApiProperty({ type: OrganizationSummaryDto })
  organization: OrganizationSummaryDto;
}

export class AuthRegisterResponseDto {
  @ApiProperty({ type: UserSystemDto })
  user: UserSystemDto;

  @ApiProperty({ type: OrganizationSummaryDto })
  organization: OrganizationSummaryDto;

  @ApiProperty({ type: HeadquarterSummaryDto })
  headquarter: HeadquarterSummaryDto;
}

export class AuthMessageResponseDto {
  @ApiProperty({ example: 'Operation completed successfully' })
  message: string;
}
