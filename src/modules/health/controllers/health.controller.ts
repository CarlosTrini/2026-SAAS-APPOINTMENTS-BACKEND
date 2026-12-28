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

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly checkHealthService: CheckHealthService) {}

  // Ruta pública GET /health para verificar el estado de la API y la conexión activa a MySQL.
  @Get()
  @Public()
  @ApiOperation({ summary: 'Check API and MySQL database health' })
  @ApiOkResponse({
    description: 'API and database are operational',
    type: HealthResponseDto,
  })
  @ApiServiceUnavailableResponse({
    description: 'Database connection is unavailable',
  })
  check(): Promise<HealthResponseDto> {
    return this.checkHealthService.execute();
  }
}
