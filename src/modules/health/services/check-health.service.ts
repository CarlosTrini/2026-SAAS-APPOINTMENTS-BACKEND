import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { HealthResponseDto } from '../dtos/health-response.dto.js';

@Injectable()
export class CheckHealthService {
  private readonly logger = new Logger(CheckHealthService.name);

  constructor(private readonly dataSource: DataSource) {}

  // Ejecuta SELECT 1 contra MySQL y devuelve estado 'ok' o lanza 503 si la base de datos no responde.
  async execute(): Promise<HealthResponseDto> {
    try {
      await this.dataSource.query('SELECT 1');

      return {
        status: 'ok',
        database: 'up',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Database health check failed: ${errorMessage}`);
      throw new ServiceUnavailableException(
        'Error de conexión con la base de datos',
      );
    }
  }
}
