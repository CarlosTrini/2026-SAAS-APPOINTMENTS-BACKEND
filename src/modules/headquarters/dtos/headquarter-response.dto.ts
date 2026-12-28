import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { DaySchedule } from '@common/utils/schedule-mapper.util.js';
import type { HeadquarterStatus } from '../entities/headquarter.entity.js';
import { DayScheduleDto } from './day-schedule.dto.js';

export class HeadquarterResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  isMain: boolean;

  @ApiProperty({ enum: ['active', 'inactive', 'maintenance'] })
  status: HeadquarterStatus;

  @ApiProperty()
  timezone: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  email: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  whatsapp: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  street: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  extNumber: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  intNumber: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  neighborhood: string | null;

  @ApiProperty()
  city: string;

  @ApiProperty()
  state: string;

  @ApiProperty()
  zipCode: string;

  @ApiProperty()
  countryCode: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  latitude: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  longitude: number | null;

  @ApiProperty({ type: [DayScheduleDto] })
  schedules: DaySchedule[];

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
