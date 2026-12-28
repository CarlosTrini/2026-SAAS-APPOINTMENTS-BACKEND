import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '@common/dtos/pagination-query.dto.js';
import type { HeadquarterStatus } from '../entities/headquarter.entity.js';

const HEADQUARTER_STATUSES = ['active', 'inactive', 'maintenance'] as const;

export class HeadquartersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by headquarter UUIDs (comma-separated or repeated)',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (Array.isArray(value)) {
      return value
        .flatMap((entry) => String(entry).split(','))
        .map((id) => id.trim())
        .filter((id) => id.length > 0);
    }
    if (typeof value === 'string') {
      return value
        .split(',')
        .map((id) => id.trim())
        .filter((id) => id.length > 0);
    }
    return value;
  })
  @IsArray()
  @IsUUID('4', { each: true })
  ids?: string[];

  @ApiPropertyOptional({ enum: HEADQUARTER_STATUSES, example: 'active' })
  @IsOptional()
  @IsIn(HEADQUARTER_STATUSES)
  status?: HeadquarterStatus;
}
