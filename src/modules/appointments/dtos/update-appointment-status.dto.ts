import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { trimToNull } from '@common/utils/string-transform.util.js';
import {
  APPOINTMENT_STATUSES,
  type AppointmentStatus,
} from '../entities/appointment.entity.js';

export class UpdateAppointmentStatusDto {
  @ApiProperty({ enum: APPOINTMENT_STATUSES, example: 'confirmed' })
  @IsIn(APPOINTMENT_STATUSES)
  status: AppointmentStatus;

  @ApiPropertyOptional({
    example: 'Cliente solicitó cancelar con 24h de anticipación',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimToNull(value))
  @IsString()
  @MaxLength(500)
  cancellationReason?: string | null;
}
