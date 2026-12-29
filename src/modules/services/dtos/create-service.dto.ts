import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimToNull } from '@common/utils/string-transform.util.js';

export class CreateServiceDto {
  @ApiProperty({ example: 'Limpieza Dental Profunda' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: 'Limpieza ultrasónica y pulido dental.' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsUUID('4')
  categoryId?: string | null;

  @ApiProperty({ example: 850, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiPropertyOptional({ example: 10, default: 0, minimum: 0, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @ApiProperty({ example: 45, minimum: 5, maximum: 1440 })
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(1440)
  durationMinutes: number;

  @ApiPropertyOptional({ example: 'https://cdn.clinica.com/services/clean.jpg' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  imageUrl?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  idHeadquarters?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440001'],
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  idStaff?: string[];

  @ApiPropertyOptional({
    description: 'Optional price overrides keyed by headquarterId',
    example: { '550e8400-e29b-41d4-a716-446655440000': 950 },
    type: 'object',
    additionalProperties: { type: 'number' },
  })
  @IsOptional()
  @IsObject()
  priceOverrides?: Record<string, number>;
}
