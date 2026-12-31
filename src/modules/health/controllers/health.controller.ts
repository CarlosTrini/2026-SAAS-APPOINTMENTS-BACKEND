import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '@common/decorators/public.decorator.js';
import { HealthResponseDto } from '../dtos/health-response.dto.js';
import { CheckHealthService } from '../services/check-health.service.js';

@ApiTags('Health') // agrupa endpoints de salud en Swagger
@Controller('health') // prefijo de ruta /api/v1/health
export class HealthController {
  constructor(private readonly checkHealthService: CheckHealthService) {}

  // Ruta pública GET /health para verificar el estado de la API y la conexión activa a MySQL.
  @Get() // define ruta GET /health
  @Public() // permite acceso público sin JWT
  @ApiOperation({ summary: 'Check API and MySQL database health' }) // resumen del endpoint en Swagger
  @ApiOkResponse({
    description: 'API and database are operational',
    type: HealthResponseDto,
  }) // documenta respuesta 200 en Swagger
  @ApiServiceUnavailableResponse({
    description: 'Database connection is unavailable',
  }) // documenta error 503 en Swagger
  check(): Promise<HealthResponseDto> {
    return this.checkHealthService.execute();
  }
}
