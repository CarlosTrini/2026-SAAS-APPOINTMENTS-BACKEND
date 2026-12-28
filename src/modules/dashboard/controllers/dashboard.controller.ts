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

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly getDashboardSummaryService: GetDashboardSummaryService,
  ) {}

  // Ruta GET /dashboard/summary para obtener KPIs, ingresos por periodo, gráficas y agenda próxima (requiere dashboard:read).
  @Get('summary')
  @RequirePermissions('dashboard:read')
  @ApiOperation({
    summary: 'Get dashboard KPIs, income summary, charts and upcoming appointments',
  })
  @ApiOkResponse({ type: DashboardSummaryResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Headquarter not found' })
  @ApiBadRequestResponse({ description: 'Invalid custom date range' })
  getSummary(
    @CurrentUser() user: JwtPayload,
    @Query() query: DashboardSummaryQueryDto,
  ): Promise<DashboardSummaryResponseDto> {
    return this.getDashboardSummaryService.execute(user, query);
  }
}
