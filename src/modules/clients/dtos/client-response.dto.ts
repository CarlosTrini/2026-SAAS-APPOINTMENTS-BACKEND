import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ClientStatus } from '../entities/client.entity.js';

export class TagResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'VIP' })
  name: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '#6366F1' })
  color: string | null;
}

export class ClientResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  idHeadquarter: string | null;

  @ApiProperty({ example: 'Laura' })
  name: string;

  @ApiProperty({ example: 'Martínez' })
  lastName: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  email: string | null;

  @ApiProperty({ example: '+525512345678' })
  phone: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  whatsapp: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '1992-05-14' })
  birthDate: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({ enum: ['active', 'inactive', 'blocked'] })
  status: ClientStatus;

  @ApiProperty({ type: [String], example: ['VIP'] })
  tags: string[];

  @ApiProperty({ example: 4 })
  completedCount: number;

  @ApiProperty({ example: 0 })
  noShowCount: number;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  lastVisitAt: string | null;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  nextAppointmentAt: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
