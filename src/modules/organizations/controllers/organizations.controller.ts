import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import {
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
import { OrganizationResponseDto } from '../dtos/organization-response.dto.js';
import { UpdateOrganizationDto } from '../dtos/update-organization.dto.js';
import { GetCurrentOrganizationService } from '../services/get-current-organization.service.js';
import { UpdateCurrentOrganizationService } from '../services/update-current-organization.service.js';

@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(
    private readonly getCurrentOrganizationService: GetCurrentOrganizationService,
    private readonly updateCurrentOrganizationService: UpdateCurrentOrganizationService,
  ) {}

  // Ruta GET /organizations/current para obtener los datos de la organización del usuario autenticado.
  @Get('current')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get the authenticated user organization' })
  @ApiOkResponse({ type: OrganizationResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiNotFoundResponse({ description: 'Organization not found' })
  getCurrent(
    @CurrentUser() user: JwtPayload,
  ): Promise<OrganizationResponseDto> {
    return this.getCurrentOrganizationService.execute(user.organizationId);
  }

  // Ruta PATCH /organizations/current para actualizar la organización del usuario (requiere headquarters:update).
  @Patch('current')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('headquarters:update')
  @ApiOperation({ summary: 'Update the authenticated user organization' })
  @ApiOkResponse({ type: OrganizationResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Organization not found' })
  updateCurrent(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateOrganizationDto,
  ): Promise<OrganizationResponseDto> {
    return this.updateCurrentOrganizationService.execute(
      user.organizationId,
      dto,
    );
  }
}
