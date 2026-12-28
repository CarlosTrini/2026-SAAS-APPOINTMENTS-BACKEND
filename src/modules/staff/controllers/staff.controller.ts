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

@ApiTags('Staff')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('staff')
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
  @Get()
  @RequirePermissions('staff:read')
  @ApiOperation({ summary: 'List staff members with pagination and filters' })
  @ApiOkResponse({ description: 'Paginated staff list' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: StaffQueryDto,
  ): Promise<ResponseDataPaginated<StaffResponseDto>> {
    return this.getStaffPaginatedService.execute(user, query);
  }

  // Ruta GET /staff/metrics para obtener el resumen de métricas del personal por estatus y rol.
  @Get('metrics')
  @RequirePermissions('staff:read')
  @ApiOperation({ summary: 'Get staff summary metrics for the organization' })
  @ApiOkResponse({ type: StaffMetricsResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  getMetrics(
    @CurrentUser() user: JwtPayload,
  ): Promise<StaffMetricsResponseDto> {
    return this.getStaffMetricsService.execute(user);
  }

  // Ruta GET /staff/:id para consultar el detalle de un colaborador sin exponer su passwordHash.
  @Get(':id')
  @RequirePermissions('staff:read')
  @ApiOperation({ summary: 'Get staff member detail' })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Staff member not found' })
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StaffResponseDto> {
    return this.getStaffByIdService.execute(user, id);
  }

  // Ruta POST /staff para registrar un colaborador con sus sedes, horarios y overrides de permisos.
  @Post()
  @RequirePermissions('staff:create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a staff member with headquarters, hours and permissions' })
  @ApiCreatedResponse({ type: StaffResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiConflictResponse({ description: 'Email is already registered' })
  @ApiBadRequestResponse({ description: 'Invalid payload or headquarters' })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateStaffDto,
  ): Promise<StaffResponseDto> {
    return this.createStaffService.execute(user, dto);
  }

  // Ruta PATCH /staff/:id para actualizar datos, sedes, horarios y permisos efectivos de un colaborador.
  @Patch(':id')
  @RequirePermissions('staff:update')
  @ApiOperation({ summary: 'Update a staff member, headquarters, hours and permissions' })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Staff member not found' })
  @ApiConflictResponse({ description: 'Email is already registered' })
  @ApiBadRequestResponse({ description: 'Invalid payload or headquarters' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
  ): Promise<StaffResponseDto> {
    return this.updateStaffService.execute(user, id, dto);
  }

  // Ruta DELETE /staff/:id para aplicar soft-delete a un colaborador (impide auto-eliminarse).
  @Delete(':id')
  @RequirePermissions('staff:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a staff member' })
  @ApiNoContentResponse({ description: 'Staff member soft-deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Staff member not found' })
  @ApiBadRequestResponse({ description: 'Cannot delete own account' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.deleteStaffService.execute(user, id);
  }

  // Ruta GET /staff/:id/time-off para listar las ausencias registradas de un colaborador.
  @Get(':id/time-off')
  @RequirePermissions('staff:read')
  @ApiOperation({ summary: 'List time-off records for a staff member' })
  @ApiOkResponse({ type: [StaffTimeOffResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Staff member not found' })
  findTimeOff(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StaffTimeOffResponseDto[]> {
    return this.getStaffTimeOffService.execute(user, id);
  }

  // Ruta POST /staff/:id/time-off para registrar una ausencia temporal (vacaciones, incapacidad, permiso, etc.).
  @Post(':id/time-off')
  @RequirePermissions('staff:update')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a time-off absence for a staff member' })
  @ApiCreatedResponse({ type: StaffTimeOffResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Staff member not found' })
  @ApiBadRequestResponse({ description: 'endsAt must be greater than startsAt' })
  createTimeOff(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStaffTimeOffDto,
  ): Promise<StaffTimeOffResponseDto> {
    return this.createStaffTimeOffService.execute(user, id, dto);
  }

  // Ruta DELETE /staff/:id/time-off/:timeOffId para eliminar un registro de ausencia de un colaborador.
  @Delete(':id/time-off/:timeOffId')
  @RequirePermissions('staff:update')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a time-off record for a staff member' })
  @ApiNoContentResponse({ description: 'Time-off record deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Staff member or time-off record not found' })
  removeTimeOff(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('timeOffId', ParseUUIDPipe) timeOffId: string,
  ): Promise<void> {
    return this.deleteStaffTimeOffService.execute(user, id, timeOffId);
  }
}
