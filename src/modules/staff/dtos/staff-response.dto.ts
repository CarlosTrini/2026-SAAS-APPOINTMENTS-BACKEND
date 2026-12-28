import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  RoleSystem,
  SystemPermission,
} from '@common/constants/permissions.constant.js';
import type { DaySchedule } from '@common/utils/schedule-mapper.util.js';
import { DayScheduleDto } from '@modules/headquarters/dtos/day-schedule.dto.js';
import type { TimeOffType } from '../entities/staff-time-off.entity.js';
import type { StaffStatus } from '../entities/staff.entity.js';

export class StaffResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  lastName: string;

  @ApiProperty()
  email: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone: string | null;

  @ApiProperty({ enum: ['owner', 'administrator', 'employee', 'receptionist'] })
  role: RoleSystem;

  @ApiProperty({
    enum: ['pending', 'active', 'inactive', 'suspended', 'terminated'],
  })
  status: StaffStatus;

  @ApiProperty({
    example: 'active',
    description: 'Effective status combining employment status and active time-off',
  })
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
  permissions: SystemPermission[];

  @ApiProperty({ type: [DayScheduleDto] })
  schedules: DaySchedule[];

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

  @ApiPropertyOptional({ type: String, nullable: true })
  hiredAt: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  terminatedAt: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class StaffMetricsByRoleDto {
  @ApiProperty()
  owner: number;

  @ApiProperty()
  administrator: number;

  @ApiProperty()
  employee: number;

  @ApiProperty()
  receptionist: number;
}

export class StaffMetricsResponseDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  active: number;

  @ApiProperty()
  inactive: number;

  @ApiProperty()
  onLeave: number;

  @ApiProperty({ type: StaffMetricsByRoleDto })
  byRole: StaffMetricsByRoleDto;
}
