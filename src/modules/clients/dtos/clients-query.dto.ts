import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '@common/dtos/pagination-query.dto.js';
import {
  CLIENT_STATUSES,
  type ClientStatus,
} from '../entities/client.entity.js';

export class ClientsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CLIENT_STATUSES })
  @IsOptional()
  @IsIn(CLIENT_STATUSES)
  status?: ClientStatus;

  @ApiPropertyOptional({ example: 'VIP', description: 'Filter by tag name' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(60)
  tag?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter by preferred headquarter',
  })
  @IsOptional()
  @IsUUID('4')
  idHeadquarter?: string;
}
