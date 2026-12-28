import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  SYSTEM_PERMISSIONS,
  SYSTEM_ROLES,
  type RoleSystem,
  type SystemPermission,
} from '@common/constants/permissions.constant.js';
import { DayScheduleDto } from '@modules/headquarters/dtos/day-schedule.dto.js';
import type { StaffStatus } from '../entities/staff.entity.js';

const STAFF_STATUSES = [
  'pending',
  'active',
  'inactive',
  'suspended',
  'terminated',
] as const;

export class CreateStaffDto {
  @ApiProperty({ example: 'Carlos' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'Mendoza' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  lastName: string;

  @ApiProperty({ example: 'carlos.mendoza@clinica.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiPropertyOptional({ example: '+525512345678' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({
    example: 'SecurePass123!',
    minLength: 8,
    description: 'Optional; omit for staff without panel access',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;

  @ApiProperty({ enum: SYSTEM_ROLES, example: 'employee' })
  @IsIn(SYSTEM_ROLES)
  role: RoleSystem;

  @ApiPropertyOptional({ enum: STAFF_STATUSES, default: 'active' })
  @IsOptional()
  @IsIn(STAFF_STATUSES)
  status?: StaffStatus;

  @ApiPropertyOptional({ example: 'Especialista Dental' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(120)
  jobPosition?: string | null;

  @ApiPropertyOptional({ example: 'https://cdn.clinica.com/avatar.jpg' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  imageUrl?: string | null;

  @ApiPropertyOptional({ example: 'María Mendoza' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(120)
  emergencyContactName?: string | null;

  @ApiPropertyOptional({ example: '+525598765432' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(30)
  emergencyContactPhone?: string | null;

  @ApiPropertyOptional({ example: 'Av. Reforma 456' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(150)
  street?: string | null;

  @ApiPropertyOptional({ example: 'Ciudad de México' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @ApiPropertyOptional({ example: 'CDMX' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  state?: string | null;

  @ApiPropertyOptional({ example: '06600' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(20)
  zipCode?: string | null;

  @ApiPropertyOptional({ example: 'MX' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(2, 2)
  countryCode?: string | null;

  @ApiPropertyOptional({ example: '2026-01-15', description: 'YYYY-MM-DD' })
  @IsOptional()
  @IsDateString()
  hiredAt?: string | null;

  @ApiProperty({
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  idHeadquarters: string[];

  @ApiPropertyOptional({
    enum: SYSTEM_PERMISSIONS,
    isArray: true,
    description: 'Desired effective permissions (overrides computed vs role)',
  })
  @IsOptional()
  @IsArray()
  @IsIn(SYSTEM_PERMISSIONS, { each: true })
  permissions?: SystemPermission[];

  @ApiPropertyOptional({ type: [DayScheduleDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DayScheduleDto)
  schedules?: DayScheduleDto[];
}
