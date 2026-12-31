import { ApiProperty } from '@nestjs/swagger';

export class UploadImagesResponseDto {
  @ApiProperty({
    type: [String],
    example: [
      'https://my-bucket.s3.us-east-1.amazonaws.com/imagenes/org-id/uuid.webp',
    ],
    description: 'URLs públicas de las imágenes subidas a S3',
  })
  urls: string[];
}
