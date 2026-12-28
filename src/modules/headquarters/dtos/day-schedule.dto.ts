import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import {
  DAY_OF_WEEK_NAMES,
  type DayOfWeekName,
} from '@common/utils/schedule-mapper.util.js';

const HH_MM_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class DayScheduleDto {
  @ApiProperty({ enum: DAY_OF_WEEK_NAMES, example: 'monday' })
  @IsIn(DAY_OF_WEEK_NAMES)
  dayOfWeek: DayOfWeekName;

  @ApiProperty({ example: true })
  @IsBoolean()
  isActive: boolean;

  @ApiProperty({ example: '09:00', description: '24h HH:mm format' })
  @IsString()
  @Matches(HH_MM_24H_REGEX, {
    message: 'startTime debe tener un formato válido de 24 horas (HH:mm)',
  })
  startTime: string;

  @ApiProperty({ example: '18:00', description: '24h HH:mm format' })
  @IsString()
  @Matches(HH_MM_24H_REGEX, {
    message: 'endTime debe tener un formato válido de 24 horas (HH:mm)',
  })
  endTime: string;

  @ApiPropertyOptional({ example: '14:00', description: '24h HH:mm format' })
  @IsOptional()
  @IsString()
  @Matches(HH_MM_24H_REGEX, {
    message: 'breakStartTime debe tener un formato válido de 24 horas (HH:mm)',
  })
  breakStartTime?: string;

  @ApiPropertyOptional({ example: '15:00', description: '24h HH:mm format' })
  @IsOptional()
  @IsString()
  @Matches(HH_MM_24H_REGEX, {
    message: 'breakEndTime debe tener un formato válido de 24 horas (HH:mm)',
  })
  breakEndTime?: string;
}
