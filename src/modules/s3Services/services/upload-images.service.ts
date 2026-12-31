import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { EnvConfig } from '@config/env.schema.js';
import type { UploadImagesResponseDto } from '../dtos/upload-images-response.dto.js';

export const MAX_S3_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_S3_IMAGES_PER_REQUEST = 10;

const MIME_TO_EXTENSION: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

function resolveImageExtension(mimetype: string): string {
  const mapped = MIME_TO_EXTENSION[mimetype.toLowerCase()];
  if (mapped) {
    return mapped;
  }

  const subtype = mimetype.split('/')[1]?.toLowerCase() ?? '';
  const sanitized = subtype.replace(/[^a-z0-9]/g, '').slice(0, 10);
  return sanitized || 'bin';
}

@Injectable()
export class UploadImagesService {
  private readonly logger = new Logger(UploadImagesService.name);

  constructor(private readonly configService: ConfigService<EnvConfig, true>) { }

  // Valida el arreglo de imágenes, las sube a S3 aisladas por organización y devuelve sus URLs.
  async execute(
    user: JwtPayload,
    files?: Express.Multer.File[],
  ): Promise<UploadImagesResponseDto> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Debes enviar al menos una imagen');
    }

    for (const file of files) {
      if (!file.mimetype || !file.mimetype.startsWith('image/')) {
        throw new BadRequestException('Solo se permiten archivos de imagen');
      }

      if (file.size > MAX_S3_IMAGE_SIZE_BYTES) {
        throw new BadRequestException(
          'Cada imagen no puede superar el tamaño máximo de 5 MB',
        );
      }
    }

    const region = (
      this.configService.get('AWS_REGION', { infer: true }) ??
      process.env.AWS_REGION
    )?.trim();
    const accessKeyId = (
      this.configService.get('AWS_ACCESS_KEY_ID', { infer: true }) ??
      process.env.AWS_ACCESS_KEY_ID
    )?.trim();
    const secretAccessKey = (
      this.configService.get('AWS_SECRET_ACCESS_KEY', { infer: true }) ??
      process.env.AWS_SECRET_ACCESS_KEY
    )?.trim();
    const bucket = (
      this.configService.get('AWS_BUCKET_NAME', { infer: true }) ??
      process.env.AWS_BUCKET_NAME
    )?.trim();

    if (!region || !accessKeyId || !secretAccessKey || !bucket) {
      this.logger.error('Missing AWS S3 environment configuration');
      throw new InternalServerErrorException(
        'El servicio de almacenamiento de imágenes no está configurado',
      );
    }

    const s3Client = new S3Client({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    const urls = await Promise.all(
      files.map(async (file) => {
        const ext = resolveImageExtension(file.mimetype);
        const key = `org-${user.organizationId}/services/images/${randomUUID()}.${ext}`;

        await s3Client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: file.buffer,
            ContentType: file.mimetype,
          }),
        );

        return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
      }),
    );

    this.logger.log(
      `Uploaded ${String(urls.length)} image(s) to S3 for organization ${user.organizationId}`,
    );

    return { urls };
  }
}
