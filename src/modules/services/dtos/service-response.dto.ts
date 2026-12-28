import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ServiceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  categoryId: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  categoryName: string | null;

  @ApiProperty({ example: 'Limpieza Dental Profunda' })
  name: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ example: 850 })
  price: number;

  @ApiProperty({ example: 10 })
  discountPercent: number;

  @ApiProperty({ example: 765 })
  finalPrice: number;

  @ApiProperty({ example: 45 })
  durationMinutes: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty({ example: true })
  isAvailable: boolean;

  @ApiProperty({ type: [String] })
  idHeadquarters: string[];

  @ApiProperty({ type: [String] })
  idStaff: string[];

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    example: {},
  })
  priceOverrides: Record<string, number>;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class ServiceCategoryMetricDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  categoryId: string | null;

  @ApiProperty({ example: 'Odontología General' })
  categoryName: string;

  @ApiProperty({ example: 5 })
  count: number;
}

export class ServiceMetricsResponseDto {
  @ApiProperty({ example: 12 })
  total: number;

  @ApiProperty({ example: 10 })
  available: number;

  @ApiProperty({ example: 2 })
  unavailable: number;

  @ApiProperty({ example: 650.5 })
  averagePrice: number;

  @ApiProperty({ example: 45 })
  averageDuration: number;

  @ApiProperty({ type: [ServiceCategoryMetricDto] })
  byCategory: ServiceCategoryMetricDto[];
}
