import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { trimToNull } from '@common/utils/string-transform.util.js';

export class CreateHeadquarterClosureDto {

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-25T00:00:00.000Z',
    description: 'Closure start timestamp in ISO-8601 UTC',
  })
  @IsDateString()
  startsAt: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-25T23:59:59.000Z',
    description: 'Closure end timestamp in ISO-8601 UTC (must be > startsAt)',
  })
  @IsDateString()
  endsAt: string;

  @ApiPropertyOptional({ example: 'Día festivo nacional' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(255)
  reason?: string | null;
}
