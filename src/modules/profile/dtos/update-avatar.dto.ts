import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsUrl, MaxLength } from 'class-validator';

export class UpdateAvatarDto {
  @ApiPropertyOptional({
    example: 'https://cdn.clinica.com/avatars/ana.webp',
    description: 'External HTTPS/HTTP avatar URL (when not uploading a file)',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  imageUrl?: string;
}
