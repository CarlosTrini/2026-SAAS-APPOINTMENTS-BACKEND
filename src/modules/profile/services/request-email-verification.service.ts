import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { EnvConfig } from '@config/env.schema.js';
import type { VerifyEmailRequestResponseDto } from '../dtos/profile-response.dto.js';
import { ProfileRepository } from '../repositories/profile.repository.js';

@Injectable()
export class RequestEmailVerificationService {
  private readonly logger = new Logger(RequestEmailVerificationService.name);

  constructor(
    private readonly profileRepository: ProfileRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  // Emite un token JWT stateless verify_email para el usuario autenticado (o responde idempotente si ya está verificado).
  async execute(user: JwtPayload): Promise<VerifyEmailRequestResponseDto> {
    const staff = await this.profileRepository.findActiveProfileById(
      user.organizationId,
      user.sub,
    );

    if (!staff) {
      throw new NotFoundException('Perfil no encontrado');
    }

    if (staff.emailVerifiedAt !== null) {
      return { message: 'El correo electrónico ya está verificado' };
    }

    const jwtSecret = this.configService.get('JWT_SECRET', { infer: true });
    const actionExpiresIn = this.configService.get('JWT_ACTION_EXPIRES_IN', {
      infer: true,
    });
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });

    const token = await this.jwtService.signAsync(
      { sub: staff.id, purpose: 'verify_email' },
      {
        secret: jwtSecret,
        expiresIn: actionExpiresIn as JwtSignOptions['expiresIn'],
      },
    );

    if (nodeEnv !== 'production') {
      this.logger.log(
        `[DEV] Email verification token generated for ${staff.email}: ${token}`,
      );
    }

    return {
      message: 'Se han enviado las instrucciones para verificar tu correo',
    };
  }
}
