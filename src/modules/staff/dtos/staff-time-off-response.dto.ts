import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  TIME_OFF_TYPES,
  type TimeOffType,
} from '../entities/staff-time-off.entity.js';

export class StaffTimeOffResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty({ format: 'uuid' })
  idStaff: string;

  @ApiProperty({ enum: TIME_OFF_TYPES })
  type: TimeOffType;

  @ApiProperty({ format: 'date-time' })
  startsAt: string;

  @ApiProperty({ format: 'date-time' })
  endsAt: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  reason: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  approvedByStaffId: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
