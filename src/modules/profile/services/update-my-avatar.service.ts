import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { EnvConfig } from '@config/env.schema.js';
import type { ProfileResponseDto } from '../dtos/profile-response.dto.js';
import type { UpdateAvatarDto } from '../dtos/update-avatar.dto.js';
import { ProfileRepository } from '../repositories/profile.repository.js';
import { GetMyProfileService } from './get-my-profile.service.js';

export interface UploadedAvatarFile {
  mimetype: string;
  size: number;
  originalname: string;
  buffer?: Buffer;
}

export const MAX_AVATAR_FILE_SIZE_BYTES = 2 * 1024 * 1024;

const ALLOWED_AVATAR_MIME_TO_EXT: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class UpdateMyAvatarService {
  private readonly logger = new Logger(UpdateMyAvatarService.name);

  constructor(
    private readonly profileRepository: ProfileRepository,
    private readonly getMyProfileService: GetMyProfileService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  // Valida MIME/tamaño del archivo multipart (<=2MB) o URL externa y actualiza staff.image_url del usuario.
  async execute(
    user: JwtPayload,
    file?: UploadedAvatarFile,
    dto?: UpdateAvatarDto,
  ): Promise<ProfileResponseDto> {
    const existing = await this.profileRepository.findActiveProfileById(
      user.organizationId,
      user.sub,
    );

    if (!existing) {
      throw new NotFoundException('Perfil no encontrado');
    }

    let nextImageUrl: string;

    if (file) {
      const ext = ALLOWED_AVATAR_MIME_TO_EXT[file.mimetype];
      if (!ext) {
        throw new BadRequestException(
          'Tipo de archivo no permitido. Formatos aceptados: JPEG, PNG o WebP',
        );
      }

      if (file.size > MAX_AVATAR_FILE_SIZE_BYTES) {
        throw new BadRequestException(
          'La imagen de avatar supera el tamaño máximo permitido de 2 MB',
        );
      }

      const fileName = `${existing.id}-${String(Date.now())}.${ext}`;
      nextImageUrl = `/uploads/avatars/${user.organizationId}/${fileName}`;

      const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
      if (file.buffer && file.buffer.length > 0 && nodeEnv !== 'test') {
        const dirPath = join(
          process.cwd(),
          'uploads',
          'avatars',
          user.organizationId,
        );
        await mkdir(dirPath, { recursive: true });
        await writeFile(join(dirPath, fileName), file.buffer);
      }
    } else if (dto?.imageUrl) {
      const trimmedUrl = dto.imageUrl.trim();
      if (trimmedUrl.length > 500) {
        throw new BadRequestException(
          'La URL del avatar no puede superar los 500 caracteres',
        );
      }
      nextImageUrl = trimmedUrl;
    } else {
      throw new BadRequestException(
        'Debes proporcionar un archivo de imagen o una URL de avatar',
      );
    }

    await this.profileRepository.updateAvatarUrl(
      user.organizationId,
      existing.id,
      nextImageUrl,
    );

    this.logger.log(`Updated avatar for staff ${existing.id}`);

    return this.getMyProfileService.execute(user);
  }
}
