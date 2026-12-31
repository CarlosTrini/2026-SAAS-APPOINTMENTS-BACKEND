import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { RequirePermissions } from '@common/decorators/require-permissions.decorator.js';
import type { ResponseDataPaginated } from '@common/dtos/paginated-response.dto.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '@common/guards/permissions.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { CreateServiceCategoryDto } from '../dtos/create-service-category.dto.js';
import { CreateServiceDto } from '../dtos/create-service.dto.js';
import { ServiceCategoryResponseDto } from '../dtos/service-category-response.dto.js';
import {
  ServiceMetricsResponseDto,
  ServiceResponseDto,
} from '../dtos/service-response.dto.js';
import { ServicesQueryDto } from '../dtos/services-query.dto.js';
import { UpdateServiceDto } from '../dtos/update-service.dto.js';
import { CreateServiceCategoryService } from '../services/create-service-category.service.js';
import { CreateServiceService } from '../services/create-service.service.js';
import { DeleteServiceService } from '../services/delete-service.service.js';
import { GetServiceByIdService } from '../services/get-service-by-id.service.js';
import { GetServiceCategoriesService } from '../services/get-service-categories.service.js';
import { GetServiceMetricsService } from '../services/get-service-metrics.service.js';
import { GetServicesPaginatedService } from '../services/get-services-paginated.service.js';
import { UpdateServiceService } from '../services/update-service.service.js';

@ApiTags('Services') // agrupa endpoints de servicios en Swagger
@ApiBearerAuth() // indica auth Bearer JWT en Swagger
@UseGuards(JwtAuthGuard, PermissionsGuard) // exige JWT y valida permisos RBAC
@Controller('services') // prefijo de ruta /api/v1/services
export class ServicesController {
  constructor(
    private readonly getServiceCategoriesService: GetServiceCategoriesService,
    private readonly createServiceCategoryService: CreateServiceCategoryService,
    private readonly getServicesPaginatedService: GetServicesPaginatedService,
    private readonly getServiceMetricsService: GetServiceMetricsService,
    private readonly getServiceByIdService: GetServiceByIdService,
    private readonly createServiceService: CreateServiceService,
    private readonly updateServiceService: UpdateServiceService,
    private readonly deleteServiceService: DeleteServiceService,
  ) {}

  // Ruta GET /services/categories para listar las categorías de servicios de la organización.
  @Get('categories') // define ruta GET /services/categories
  @RequirePermissions('services:read') // exige permiso RBAC services:read
  @ApiOperation({ summary: 'List service categories for the organization' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: [ServiceCategoryResponseDto] }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  findCategories(
    @CurrentUser() user: JwtPayload,
  ): Promise<ServiceCategoryResponseDto[]> {
    return this.getServiceCategoriesService.execute(user);
  }

  // Ruta POST /services/categories para crear una nueva categoría única dentro de la organización.
  @Post('categories') // define ruta POST /services/categories
  @RequirePermissions('services:create') // exige permiso RBAC services:create
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({ summary: 'Create a service category for the organization' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: ServiceCategoryResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiConflictResponse({ description: 'Category name already exists' }) // documenta error 409 en Swagger
  createCategory(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateServiceCategoryDto,
  ): Promise<ServiceCategoryResponseDto> {
    return this.createServiceCategoryService.execute(user, dto);
  }

  // Ruta GET /services/metrics para obtener métricas agregadas del catálogo de servicios.
  @Get('metrics') // define ruta GET /services/metrics
  @RequirePermissions('services:read') // exige permiso RBAC services:read
  @ApiOperation({ summary: 'Get service catalog metrics for the organization' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: ServiceMetricsResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  getMetrics(
    @CurrentUser() user: JwtPayload,
  ): Promise<ServiceMetricsResponseDto> {
    return this.getServiceMetricsService.execute(user);
  }

  // Ruta GET /services para listar servicios paginados con filtros de sede, categoría y disponibilidad.
  @Get() // define ruta GET /services
  @RequirePermissions('services:read') // exige permiso RBAC services:read
  @ApiOperation({ summary: 'List services with pagination and filters' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ description: 'Paginated service list' }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: ServicesQueryDto,
  ): Promise<ResponseDataPaginated<ServiceResponseDto>> {
    return this.getServicesPaginatedService.execute(user, query);
  }

  // Ruta GET /services/:id para consultar el detalle de un servicio con precios por sede y especialistas.
  @Get(':id') // define ruta GET /services/:id
  @RequirePermissions('services:read') // exige permiso RBAC services:read
  @ApiOperation({ summary: 'Get service details' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: ServiceResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Service not found' }) // documenta error 404 en Swagger
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ServiceResponseDto> {
    return this.getServiceByIdService.execute(user, id);
  }

  // Ruta POST /services para crear un servicio con asignación a sedes, priceOverrides y staff.
  @Post() // define ruta POST /services
  @RequirePermissions('services:create') // exige permiso RBAC services:create
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({
    summary: 'Create a service with headquarter price overrides and staff',
  }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: ServiceResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiConflictResponse({ description: 'Service name already exists' }) // documenta error 409 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or relations' }) // documenta error 400 en Swagger
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateServiceDto,
  ): Promise<ServiceResponseDto> {
    return this.createServiceService.execute(user, dto);
  }

  // Ruta PATCH /services/:id para actualizar un servicio, sus precios por sede y sus especialistas.
  @Patch(':id') // define ruta PATCH /services/:id
  @RequirePermissions('services:update') // exige permiso RBAC services:update
  @ApiOperation({
    summary: 'Update a service, headquarter price overrides and staff',
  }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: ServiceResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Service not found' }) // documenta error 404 en Swagger
  @ApiConflictResponse({ description: 'Service name already exists' }) // documenta error 409 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or relations' }) // documenta error 400 en Swagger
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
  ): Promise<ServiceResponseDto> {
    return this.updateServiceService.execute(user, id, dto);
  }

  // Ruta DELETE /services/:id para aplicar soft-delete a un servicio del catálogo.
  @Delete(':id') // define ruta DELETE /services/:id
  @RequirePermissions('services:delete') // exige permiso RBAC services:delete
  @HttpCode(HttpStatus.NO_CONTENT) // responde con código HTTP 204 sin cuerpo
  @ApiOperation({ summary: 'Soft-delete a service' }) // resumen del endpoint en Swagger
  @ApiNoContentResponse({ description: 'Service soft-deleted' }) // documenta respuesta 204 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Service not found' }) // documenta error 404 en Swagger
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.deleteServiceService.execute(user, id);
  }
}
