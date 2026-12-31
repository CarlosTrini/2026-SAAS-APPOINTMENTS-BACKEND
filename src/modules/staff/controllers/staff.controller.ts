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
import { CreateStaffTimeOffDto } from '../dtos/create-staff-time-off.dto.js';
import { CreateStaffDto } from '../dtos/create-staff.dto.js';
import { StaffQueryDto } from '../dtos/staff-query.dto.js';
import {
  StaffMetricsResponseDto,
  StaffResponseDto,
} from '../dtos/staff-response.dto.js';
import { StaffTimeOffResponseDto } from '../dtos/staff-time-off-response.dto.js';
import { UpdateStaffDto } from '../dtos/update-staff.dto.js';
import { CreateStaffTimeOffService } from '../services/create-staff-time-off.service.js';
import { CreateStaffService } from '../services/create-staff.service.js';
import { DeleteStaffTimeOffService } from '../services/delete-staff-time-off.service.js';
import { DeleteStaffService } from '../services/delete-staff.service.js';
import { GetStaffByIdService } from '../services/get-staff-by-id.service.js';
import { GetStaffMetricsService } from '../services/get-staff-metrics.service.js';
import { GetStaffPaginatedService } from '../services/get-staff-paginated.service.js';
import { GetStaffTimeOffService } from '../services/get-staff-time-off.service.js';
import { UpdateStaffService } from '../services/update-staff.service.js';

@ApiTags('Staff') // agrupa endpoints de personal en Swagger
@ApiBearerAuth() // indica auth Bearer JWT en Swagger
@UseGuards(JwtAuthGuard, PermissionsGuard) // exige JWT y valida permisos RBAC
@Controller('staff') // prefijo de ruta /api/v1/staff
export class StaffController {
  constructor(
    private readonly getStaffPaginatedService: GetStaffPaginatedService,
    private readonly getStaffMetricsService: GetStaffMetricsService,
    private readonly getStaffByIdService: GetStaffByIdService,
    private readonly createStaffService: CreateStaffService,
    private readonly updateStaffService: UpdateStaffService,
    private readonly deleteStaffService: DeleteStaffService,
    private readonly getStaffTimeOffService: GetStaffTimeOffService,
    private readonly createStaffTimeOffService: CreateStaffTimeOffService,
    private readonly deleteStaffTimeOffService: DeleteStaffTimeOffService,
  ) {}

  // Ruta GET /staff para listar colaboradores paginados con filtros de sede, rol, estatus y búsqueda.
  @Get() // define ruta GET /staff
  @RequirePermissions('staff:read') // exige permiso RBAC staff:read
  @ApiOperation({ summary: 'List staff members with pagination and filters' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ description: 'Paginated staff list' }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: StaffQueryDto,
  ): Promise<ResponseDataPaginated<StaffResponseDto>> {
    return this.getStaffPaginatedService.execute(user, query);
  }

  // Ruta GET /staff/metrics para obtener el resumen de métricas del personal por estatus y rol.
  @Get('metrics') // define ruta GET /staff/metrics
  @RequirePermissions('staff:read') // exige permiso RBAC staff:read
  @ApiOperation({ summary: 'Get staff summary metrics for the organization' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: StaffMetricsResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  getMetrics(
    @CurrentUser() user: JwtPayload,
  ): Promise<StaffMetricsResponseDto> {
    return this.getStaffMetricsService.execute(user);
  }

  // Ruta GET /staff/:id para consultar el detalle de un colaborador sin exponer su passwordHash.
  @Get(':id') // define ruta GET /staff/:id
  @RequirePermissions('staff:read') // exige permiso RBAC staff:read
  @ApiOperation({ summary: 'Get staff member detail' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: StaffResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Staff member not found' }) // documenta error 404 en Swagger
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StaffResponseDto> {
    return this.getStaffByIdService.execute(user, id);
  }

  // Ruta POST /staff para registrar un colaborador con sus sedes, horarios y overrides de permisos.
  @Post() // define ruta POST /staff
  @RequirePermissions('staff:create') // exige permiso RBAC staff:create
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({ summary: 'Create a staff member with headquarters, hours and permissions' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: StaffResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiConflictResponse({ description: 'Email is already registered' }) // documenta error 409 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or headquarters' }) // documenta error 400 en Swagger
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateStaffDto,
  ): Promise<StaffResponseDto> {
    return this.createStaffService.execute(user, dto);
  }

  // Ruta PATCH /staff/:id para actualizar datos, sedes, horarios y permisos efectivos de un colaborador.
  @Patch(':id') // define ruta PATCH /staff/:id
  @RequirePermissions('staff:update') // exige permiso RBAC staff:update
  @ApiOperation({ summary: 'Update a staff member, headquarters, hours and permissions' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: StaffResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Staff member not found' }) // documenta error 404 en Swagger
  @ApiConflictResponse({ description: 'Email is already registered' }) // documenta error 409 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or headquarters' }) // documenta error 400 en Swagger
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
  ): Promise<StaffResponseDto> {
    return this.updateStaffService.execute(user, id, dto);
  }

  // Ruta DELETE /staff/:id para aplicar soft-delete a un colaborador (impide auto-eliminarse).
  @Delete(':id') // define ruta DELETE /staff/:id
  @RequirePermissions('staff:delete') // exige permiso RBAC staff:delete
  @HttpCode(HttpStatus.NO_CONTENT) // responde con código HTTP 204 sin cuerpo
  @ApiOperation({ summary: 'Soft-delete a staff member' }) // resumen del endpoint en Swagger
  @ApiNoContentResponse({ description: 'Staff member soft-deleted' }) // documenta respuesta 204 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Staff member not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({ description: 'Cannot delete own account' }) // documenta error 400 en Swagger
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.deleteStaffService.execute(user, id);
  }

  // Ruta GET /staff/:id/time-off para listar las ausencias registradas de un colaborador.
  @Get(':id/time-off') // define ruta GET /staff/:id/time-off
  @RequirePermissions('staff:read') // exige permiso RBAC staff:read
  @ApiOperation({ summary: 'List time-off records for a staff member' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: [StaffTimeOffResponseDto] }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Staff member not found' }) // documenta error 404 en Swagger
  findTimeOff(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StaffTimeOffResponseDto[]> {
    return this.getStaffTimeOffService.execute(user, id);
  }

  // Ruta POST /staff/:id/time-off para registrar una ausencia temporal (vacaciones, incapacidad, permiso, etc.).
  @Post(':id/time-off') // define ruta POST /staff/:id/time-off
  @RequirePermissions('staff:update') // exige permiso RBAC staff:update
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({ summary: 'Register a time-off absence for a staff member' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: StaffTimeOffResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Staff member not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({ description: 'endsAt must be greater than startsAt' }) // documenta error 400 en Swagger
  createTimeOff(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStaffTimeOffDto,
  ): Promise<StaffTimeOffResponseDto> {
    return this.createStaffTimeOffService.execute(user, id, dto);
  }

  // Ruta DELETE /staff/:id/time-off/:timeOffId para eliminar un registro de ausencia de un colaborador.
  @Delete(':id/time-off/:timeOffId') // define ruta DELETE /staff/:id/time-off/:timeOffId
  @RequirePermissions('staff:update') // exige permiso RBAC staff:update
  @HttpCode(HttpStatus.NO_CONTENT) // responde con código HTTP 204 sin cuerpo
  @ApiOperation({ summary: 'Delete a time-off record for a staff member' }) // resumen del endpoint en Swagger
  @ApiNoContentResponse({ description: 'Time-off record deleted' }) // documenta respuesta 204 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Staff member or time-off record not found' }) // documenta error 404 en Swagger
  removeTimeOff(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('timeOffId', ParseUUIDPipe) timeOffId: string,
  ): Promise<void> {
    return this.deleteStaffTimeOffService.execute(user, id, timeOffId);
  }
}
