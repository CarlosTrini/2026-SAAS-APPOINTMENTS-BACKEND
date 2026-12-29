import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  trimLowerToNull,
  trimToNull,
} from '@common/utils/string-transform.util.js';
import {
  CLIENT_STATUSES,
  type ClientStatus,
} from '../entities/client.entity.js';

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class CreateClientDto {
  @ApiProperty({ example: 'Laura' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'Martínez' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  lastName: string;

  @ApiProperty({ example: '+525512345678' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(7)
  @MaxLength(30)
  phone: string;

  @ApiPropertyOptional({ example: 'laura.martinez@example.com' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimLowerToNull(value))
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ example: '+525512345678' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(30)
  whatsapp?: string | null;

  @ApiPropertyOptional({
    example: '1992-05-14',
    description: 'Date of birth in YYYY-MM-DD format (must be > 1900-01-01)',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @Matches(YYYY_MM_DD_REGEX, {
    message: 'birthDate debe tener el formato YYYY-MM-DD',
  })
  birthDate?: string | null;

  @ApiPropertyOptional({ example: 'Alérgica a la penicilina' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional({ enum: CLIENT_STATUSES, default: 'active' })
  @IsOptional()
  @IsIn(CLIENT_STATUSES)
  status?: ClientStatus;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Preferred headquarter ID',
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsUUID('4')
  idHeadquarter?: string | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['VIP', 'Ortodoncia'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  tags?: string[];
}
