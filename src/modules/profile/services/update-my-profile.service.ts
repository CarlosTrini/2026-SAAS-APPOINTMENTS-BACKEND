import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ProfileResponseDto } from '../dtos/profile-response.dto.js';
import type { UpdateProfileDto } from '../dtos/update-profile.dto.js';
import {
  type OwnProfilePatch,
  ProfileRepository,
} from '../repositories/profile.repository.js';
import { GetMyProfileService } from './get-my-profile.service.js';

const BCRYPT_SALT_ROUNDS = 10;

@Injectable()
export class UpdateMyProfileService {
  private readonly logger = new Logger(UpdateMyProfileService.name);

  constructor(
    private readonly profileRepository: ProfileRepository,
    private readonly getMyProfileService: GetMyProfileService,
  ) {}

  // Actualiza solo campos personales permitidos ignorando escalación de privilegios y reinicia emailVerifiedAt si cambia email.
  async execute(
    user: JwtPayload,
    dto: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    const existing = await this.profileRepository.findActiveProfileById(
      user.organizationId,
      user.sub,
    );

    if (!existing) {
      throw new NotFoundException('Perfil no encontrado');
    }

    const patch: OwnProfilePatch = {};

    if (dto.name !== undefined) {
      patch.firstName = dto.name;
    }
    if (dto.lastName !== undefined) {
      patch.lastName = dto.lastName;
    }
    if (dto.phone !== undefined) {
      patch.phone = dto.phone;
    }
    if (dto.emergencyContactName !== undefined) {
      patch.emergencyContactName = dto.emergencyContactName;
    }
    if (dto.emergencyContactPhone !== undefined) {
      patch.emergencyContactPhone = dto.emergencyContactPhone;
    }
    if (dto.street !== undefined) {
      patch.street = dto.street;
    }
    if (dto.city !== undefined) {
      patch.city = dto.city;
    }
    if (dto.state !== undefined) {
      patch.state = dto.state;
    }
    if (dto.zipCode !== undefined) {
      patch.zipCode = dto.zipCode;
    }
    if (dto.countryCode !== undefined) {
      patch.countryCode = dto.countryCode;
    }

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      if (normalizedEmail !== existing.email.toLowerCase()) {
        const emailTaken =
          await this.profileRepository.existsActiveEmailExcludingStaff(
            normalizedEmail,
            existing.id,
          );

        if (emailTaken) {
          throw new ConflictException(
            'El correo electrónico ya está registrado',
          );
        }

        patch.email = normalizedEmail;
        patch.emailVerifiedAt = null;
      }
    }

    if (dto.password !== undefined && dto.password.trim().length > 0) {
      if (dto.password.length < 8) {
        throw new BadRequestException(
          'La contraseña debe tener al menos 8 caracteres',
        );
      }
      patch.passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    }

    await this.profileRepository.updateOwnProfileFields(
      user.organizationId,
      existing.id,
      patch,
    );

    this.logger.log(`Updated own profile for staff ${existing.id}`);

    return this.getMyProfileService.execute(user);
  }
}
