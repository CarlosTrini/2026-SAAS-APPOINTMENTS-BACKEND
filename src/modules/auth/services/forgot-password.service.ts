import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type { EnvConfig } from '@config/env.schema.js';
import type { AuthMessageResponseDto } from '../dtos/auth-response.dto.js';
import type { ForgotPasswordDto } from '../dtos/forgot-password.dto.js';
import { AuthStaffRepository } from '../repositories/auth-staff.repository.js';

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'Si existe una cuenta asociada a ese correo, se ha enviado un enlace para restablecer la contraseña.';

@Injectable()
export class ForgotPasswordService {
  private readonly logger = new Logger(ForgotPasswordService.name);

  constructor(
    private readonly authStaffRepository: AuthStaffRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  // Genera un token JWT stateless de recuperación firmado con JWT_SECRET + passwordHash y responde mensaje genérico.
  async execute(dto: ForgotPasswordDto): Promise<AuthMessageResponseDto> {
    const staff = await this.authStaffRepository.findActiveByEmailWithRole(
      dto.email,
    );

    if (!staff || !staff.passwordHash || staff.status !== 'active') {
      return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
    }

    const jwtSecret = this.configService.get('JWT_SECRET', { infer: true });
    const actionExpiresIn = this.configService.get('JWT_ACTION_EXPIRES_IN', {
      infer: true,
    });
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });

    const token = await this.jwtService.signAsync(
      { sub: staff.id, purpose: 'password_reset' },
      {
        secret: `${jwtSecret}${staff.passwordHash}`,
        expiresIn: actionExpiresIn as JwtSignOptions['expiresIn'],
      },
    );

    if (nodeEnv !== 'production') {
      this.logger.log(
        `[DEV] Password reset token generated for ${staff.email}: ${token}`,
      );
    }

    return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
  }
}
