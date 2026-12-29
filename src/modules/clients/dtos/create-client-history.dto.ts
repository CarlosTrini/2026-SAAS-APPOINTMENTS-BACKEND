import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { trimToNull } from '@common/utils/string-transform.util.js';

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class CreateClientHistoryAttachmentDto {
  @ApiProperty({ example: 'https://cdn.clinica.com/records/xray-01.jpg' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  fileUrl: string;

  @ApiPropertyOptional({ example: 'image/jpeg' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(100)
  mimeType?: string | null;

  @ApiPropertyOptional({ example: 'Radiografía panorámica inicial' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(255)
  caption?: string | null;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateClientHistoryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  idHeadquarter: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Staff member who performed the procedure (defaults to current user)',
  })
  @IsOptional()
  @IsUUID('4')
  idStaff?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsUUID('4')
  idAppointment?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsUUID('4')
  idService?: string | null;

  @ApiProperty({ example: 'Limpieza Dental y Revisión General' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title: string;

  @ApiProperty({ example: 'Se realizó profilaxis completa sin complicaciones.' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  description: string;

  @ApiPropertyOptional({ example: 'Recomendar cepillo de cerdas suaves.' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(3000)
  notes?: string | null;

  @ApiPropertyOptional({
    example: '2026-10-20',
    description: 'Recommended follow-up date (YYYY-MM-DD)',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @Matches(YYYY_MM_DD_REGEX, {
    message: 'nextVisitRecommendation debe tener el formato YYYY-MM-DD',
  })
  nextVisitRecommendation?: string | null;

  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-04-20T16:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  performedAt?: string;

  @ApiPropertyOptional({ type: [CreateClientHistoryAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateClientHistoryAttachmentDto)
  attachments?: CreateClientHistoryAttachmentDto[];
}
