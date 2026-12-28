import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ClientHistoryAttachmentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  fileUrl: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  mimeType: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  caption: string | null;

  @ApiProperty()
  sortOrder: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class ClientHistoryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty({ format: 'uuid' })
  idHeadquarter: string;

  @ApiProperty({ format: 'uuid' })
  idClient: string;

  @ApiProperty({ format: 'uuid' })
  idStaff: string;

  @ApiProperty({ example: 'Dra. Ana García' })
  staffName: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  idAppointment: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  idService: string | null;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  nextVisitRecommendation: string | null;

  @ApiProperty({ format: 'date-time' })
  performedAt: string;

  @ApiProperty({ type: [ClientHistoryAttachmentResponseDto] })
  attachments: ClientHistoryAttachmentResponseDto[];

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
