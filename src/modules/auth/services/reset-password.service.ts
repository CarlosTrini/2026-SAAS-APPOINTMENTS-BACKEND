import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { EnvConfig } from '@config/env.schema.js';
import type { AuthMessageResponseDto } from '../dtos/auth-response.dto.js';
import type { ResetPasswordDto } from '../dtos/reset-password.dto.js';
import { AuthStaffRepository } from '../repositories/auth-staff.repository.js';

const BCRYPT_SALT_ROUNDS = 12;

interface PasswordResetTokenPayload {
  sub?: unknown;
  purpose?: unknown;
}

@Injectable()
export class ResetPasswordService {
  private readonly logger = new Logger(ResetPasswordService.name);

  constructor(
    private readonly authStaffRepository: AuthStaffRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  // Valida el token stateless de recuperación y actualiza passwordHash (invalidando automáticamente el token usado).
  async execute(dto: ResetPasswordDto): Promise<AuthMessageResponseDto> {
    const decoded = this.jwtService.decode<PasswordResetTokenPayload | null>(
      dto.token,
    );

    if (
      !decoded ||
      typeof decoded.sub !== 'string' ||
      decoded.purpose !== 'password_reset'
    ) {
      throw new BadRequestException(
        'El token para restablecer la contraseña es inválido o ha expirado',
      );
    }

    const staff = await this.authStaffRepository.findActiveById(decoded.sub);

    if (!staff || !staff.passwordHash || staff.status !== 'active') {
      throw new BadRequestException(
        'El token para restablecer la contraseña es inválido o ha expirado',
      );
    }

    const jwtSecret = this.configService.get('JWT_SECRET', { infer: true });

    try {
      const verified =
        await this.jwtService.verifyAsync<PasswordResetTokenPayload>(
          dto.token,
          {
            secret: `${jwtSecret}${staff.passwordHash}`,
          },
        );

      if (verified.purpose !== 'password_reset' || verified.sub !== staff.id) {
        throw new BadRequestException(
          'El token para restablecer la contraseña es inválido o ha expirado',
        );
      }
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.warn(
        `Invalid or expired password reset token for staffId: ${staff.id}`,
      );
      throw new BadRequestException(
        'El token para restablecer la contraseña es inválido o ha expirado',
      );
    }

    const newPasswordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    await this.authStaffRepository.updatePasswordHash(
      staff.id,
      staff.organizationId,
      newPasswordHash,
    );

    this.logger.log(`Password reset completed for staffId: ${staff.id}`);

    return { message: 'La contraseña se ha restablecido correctamente' };
  }
}
