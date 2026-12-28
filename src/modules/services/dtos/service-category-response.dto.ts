import { ApiProperty } from '@nestjs/swagger';

export class ServiceCategoryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty({ example: 'Odontología General' })
  name: string;

  @ApiProperty({ example: 0 })
  sortOrder: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
