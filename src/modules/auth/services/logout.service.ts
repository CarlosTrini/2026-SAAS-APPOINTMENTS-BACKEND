import { Injectable, Logger } from '@nestjs/common';
import type { AuthMessageResponseDto } from '../dtos/auth-response.dto.js';

@Injectable()
export class LogoutService {
  private readonly logger = new Logger(LogoutService.name);

  // Registra el cierre de sesión y devuelve el mensaje de confirmación al cliente.
  execute(): AuthMessageResponseDto {
    this.logger.debug('Session logout requested');
    return { message: 'Sesión cerrada correctamente' };
  }
}
