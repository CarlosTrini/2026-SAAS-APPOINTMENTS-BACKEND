import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { EnvConfig } from '@config/env.schema.js';
import type { AuthMessageResponseDto } from '../dtos/auth-response.dto.js';
import type { VerifyEmailDto } from '../dtos/verify-email.dto.js';
import { AuthStaffRepository } from '../repositories/auth-staff.repository.js';

interface VerifyEmailTokenPayload {
  sub?: unknown;
  purpose?: unknown;
}

@Injectable()
export class VerifyEmailService {
  private readonly logger = new Logger(VerifyEmailService.name);

  constructor(
    private readonly authStaffRepository: AuthStaffRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  // Verifica el token stateless verify_email y registra la fecha de verificación en staff.email_verified_at.
  async execute(dto: VerifyEmailDto): Promise<AuthMessageResponseDto> {
    const jwtSecret = this.configService.get('JWT_SECRET', { infer: true });

    let verified: VerifyEmailTokenPayload;
    try {
      verified = await this.jwtService.verifyAsync<VerifyEmailTokenPayload>(
        dto.token,
        { secret: jwtSecret },
      );
    } catch {
      this.logger.warn('Failed email verification: invalid or expired token');
      throw new BadRequestException(
        'El token de verificación es inválido o ha expirado',
      );
    }

    if (
      verified.purpose !== 'verify_email' ||
      typeof verified.sub !== 'string'
    ) {
      throw new BadRequestException(
        'El token de verificación es inválido o ha expirado',
      );
    }

    const staff = await this.authStaffRepository.findActiveById(verified.sub);

    if (!staff) {
      throw new BadRequestException(
        'El token de verificación es inválido o ha expirado',
      );
    }

    await this.authStaffRepository.markEmailVerified(
      staff.id,
      staff.organizationId,
      new Date(),
    );

    this.logger.log(`Email verified for staffId: ${staff.id}`);

    return { message: 'Correo electrónico verificado correctamente' };
  }
}
