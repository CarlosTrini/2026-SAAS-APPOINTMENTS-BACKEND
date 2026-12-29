import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trimToNull } from '@common/utils/string-transform.util.js';
import {
  APPOINTMENT_SOURCES,
  type AppointmentSource,
} from '../entities/appointment.entity.js';
import { AppointmentItemDto } from './appointment-item.dto.js';

export class CreateAppointmentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  idHeadquarter: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  idClient: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  idStaff: string;

  @ApiProperty({ format: 'date-time', example: '2026-05-10T15:00:00.000Z' })
  @IsDateString()
  startAt: string;

  @ApiPropertyOptional({
    format: 'date-time',
    nullable: true,
    example: '2026-05-10T16:00:00.000Z',
    description: 'Optional end time; null means open-ended appointment',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsDateString()
  endAt?: string | null;

  @ApiPropertyOptional({ enum: APPOINTMENT_SOURCES, default: 'admin' })
  @IsOptional()
  @IsIn(APPOINTMENT_SOURCES)
  source?: AppointmentSource;

  @ApiPropertyOptional({ example: 0, default: 0, minimum: 0, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @ApiPropertyOptional({ example: 'Cliente prefiere atención en planta baja' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsUUID('4')
  rescheduledFromId?: string | null;

  @ApiProperty({ type: [AppointmentItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AppointmentItemDto)
  items: AppointmentItemDto[];
}
