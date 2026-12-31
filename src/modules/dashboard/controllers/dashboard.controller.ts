import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { RequirePermissions } from '@common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '@common/guards/permissions.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { DashboardSummaryQueryDto } from '../dtos/dashboard-summary-query.dto.js';
import { DashboardSummaryResponseDto } from '../dtos/dashboard-summary-response.dto.js';
import { GetDashboardSummaryService } from '../services/get-dashboard-summary.service.js';

@ApiTags('Dashboard') // agrupa endpoints del dashboard en Swagger
@ApiBearerAuth() // indica auth Bearer JWT en Swagger
@UseGuards(JwtAuthGuard, PermissionsGuard) // exige JWT y valida permisos RBAC
@Controller('dashboard') // prefijo de ruta /api/v1/dashboard
export class DashboardController {
  constructor(
    private readonly getDashboardSummaryService: GetDashboardSummaryService,
  ) {}

  // Ruta GET /dashboard/summary para obtener KPIs, ingresos por periodo, gráficas y agenda próxima (requiere dashboard:read).
  @Get('summary') // define ruta GET /dashboard/summary
  @RequirePermissions('dashboard:read') // exige permiso RBAC dashboard:read
  @ApiOperation({
    summary: 'Get dashboard KPIs, income summary, charts and upcoming appointments',
  }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: DashboardSummaryResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Headquarter not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid custom date range' }) // documenta error 400 en Swagger
  getSummary(
    @CurrentUser() user: JwtPayload,
    @Query() query: DashboardSummaryQueryDto,
  ): Promise<DashboardSummaryResponseDto> {
    return this.getDashboardSummaryService.execute(user, query);
  }
}
