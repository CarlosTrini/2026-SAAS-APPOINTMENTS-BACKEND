import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import {
  SYSTEM_ROLES,
  type RoleSystem,
} from '@common/constants/permissions.constant.js';
import { PaginationQueryDto } from '@common/dtos/pagination-query.dto.js';
import type { StaffStatus } from '../entities/staff.entity.js';

const STAFF_STATUSES = [
  'pending',
  'active',
  'inactive',
  'suspended',
  'terminated',
] as const;

export class StaffQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Filter by headquarter' })
  @IsOptional()
  @IsUUID('4')
  idHeadquarter?: string;

  @ApiPropertyOptional({ enum: SYSTEM_ROLES })
  @IsOptional()
  @IsIn(SYSTEM_ROLES)
  role?: RoleSystem;

  @ApiPropertyOptional({ enum: STAFF_STATUSES })
  @IsOptional()
  @IsIn(STAFF_STATUSES)
  status?: StaffStatus;
}
