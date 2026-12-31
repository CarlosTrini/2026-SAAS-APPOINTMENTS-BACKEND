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

@ApiTags('Organizations') // agrupa endpoints de organizaciones en Swagger
@ApiBearerAuth() // indica auth Bearer JWT en Swagger
@Controller('organizations') // prefijo de ruta /api/v1/organizations
export class OrganizationsController {
  constructor(
    private readonly getCurrentOrganizationService: GetCurrentOrganizationService,
    private readonly updateCurrentOrganizationService: UpdateCurrentOrganizationService,
  ) { }

  // Ruta GET /organizations/current para obtener los datos de la organización del usuario autenticado (requiere organization:read).
  @Get('current') // define ruta GET /organizations/current
  @UseGuards(JwtAuthGuard, PermissionsGuard) // exige JWT y valida permisos RBAC
  @RequirePermissions('organization:read') // exige permiso RBAC organization:read
  @ApiOperation({ summary: 'Get the authenticated user organization' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: OrganizationResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Organization not found' }) // documenta error 404 en Swagger
  getCurrent(
    @CurrentUser() user: JwtPayload,
  ): Promise<OrganizationResponseDto> {
    return this.getCurrentOrganizationService.execute(user.organizationId);
  }

  // Ruta PATCH /organizations/current para actualizar la organización del usuario (requiere organization:update).
  @Patch('current') // define ruta PATCH /organizations/current
  @UseGuards(JwtAuthGuard, PermissionsGuard) // exige JWT y valida permisos RBAC
  @RequirePermissions('organization:update') // exige permiso RBAC organization:update
  @ApiOperation({ summary: 'Update the authenticated user organization' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: OrganizationResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Organization not found' }) // documenta error 404 en Swagger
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
