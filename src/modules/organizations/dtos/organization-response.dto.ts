import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { OrganizationStatus } from '../entities/organization.entity.js';

export class OrganizationResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Clínica Dental Sonrisa' })
  name: string;

  @ApiProperty({ example: 'clinica-dental-sonrisa' })
  slug: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  legalName: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  taxId: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  email: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  logoUrl: string | null;

  @ApiProperty({ example: 'MXN' })
  defaultCurrency: string;

  @ApiProperty({ example: 'America/Mexico_City' })
  defaultTimezone: string;

  @ApiProperty({ example: 'MX' })
  countryCode: string;

  @ApiProperty({ enum: ['trial', 'active', 'suspended', 'cancelled'] })
  status: OrganizationStatus;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
