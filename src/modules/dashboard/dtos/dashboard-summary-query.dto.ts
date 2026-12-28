import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

export const DASHBOARD_PRESETS = [
  'today',
  'week',
  'month',
  'year',
  'custom',
] as const;

export type DashboardPreset = (typeof DASHBOARD_PRESETS)[number];

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class DashboardSummaryQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Optional headquarter filter; omit to aggregate all accessible headquarters',
  })
  @IsOptional()
  @IsUUID('4')
  idHeadquarter?: string;

  @ApiPropertyOptional({
    enum: DASHBOARD_PRESETS,
    default: 'month',
    example: 'month',
  })
  @IsOptional()
  @IsIn(DASHBOARD_PRESETS)
  preset?: DashboardPreset;

  @ApiPropertyOptional({
    example: '2026-04-01',
    description: 'Required when preset is custom (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsString()
  @Matches(YYYY_MM_DD_REGEX, {
    message: 'startDate debe tener el formato YYYY-MM-DD',
  })
  startDate?: string;

  @ApiPropertyOptional({
    example: '2026-04-30',
    description: 'Required when preset is custom (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsString()
  @Matches(YYYY_MM_DD_REGEX, {
    message: 'endDate debe tener el formato YYYY-MM-DD',
  })
  endDate?: string;
}
