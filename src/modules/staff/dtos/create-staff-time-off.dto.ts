import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trimToNull } from '@common/utils/string-transform.util.js';
import {
  TIME_OFF_TYPES,
  type TimeOffType,
} from '../entities/staff-time-off.entity.js';

export class CreateStaffTimeOffDto {
  @ApiProperty({ enum: TIME_OFF_TYPES, example: 'vacation' })
  @IsIn(TIME_OFF_TYPES)
  type: TimeOffType;

  @ApiProperty({
    format: 'date-time',
    example: '2026-07-01T00:00:00.000Z',
  })
  @IsDateString()
  startsAt: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-07-07T23:59:59.000Z',
  })
  @IsDateString()
  endsAt: string;

  @ApiPropertyOptional({ example: 'Vacaciones anuales' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(255)
  reason?: string | null;
}
