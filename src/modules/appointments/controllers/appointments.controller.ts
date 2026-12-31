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
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { RequirePermissions } from '@common/decorators/require-permissions.decorator.js';
import type { ResponseDataPaginated } from '@common/dtos/paginated-response.dto.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '@common/guards/permissions.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import {
  AppointmentEnrichedResponseDto,
  AppointmentMetricsResponseDto,
} from '../dtos/appointment-response.dto.js';
import { AppointmentsQueryDto } from '../dtos/appointments-query.dto.js';
import { CreateAppointmentDto } from '../dtos/create-appointment.dto.js';
import { CreatePaymentDto } from '../dtos/create-payment.dto.js';
import { UpdateAppointmentStatusDto } from '../dtos/update-appointment-status.dto.js';
import { UpdateAppointmentDto } from '../dtos/update-appointment.dto.js';
import { CreateAppointmentService } from '../services/create-appointment.service.js';
import { DeleteAppointmentService } from '../services/delete-appointment.service.js';
import { GetAppointmentByIdService } from '../services/get-appointment-by-id.service.js';
import { GetAppointmentMetricsService } from '../services/get-appointment-metrics.service.js';
import { GetAppointmentsService } from '../services/get-appointments.service.js';
import { RecordAppointmentPaymentService } from '../services/record-appointment-payment.service.js';
import { UpdateAppointmentStatusService } from '../services/update-appointment-status.service.js';
import { UpdateAppointmentService } from '../services/update-appointment.service.js';

@ApiTags('Appointments') // agrupa endpoints de citas en Swagger
@ApiBearerAuth() // indica auth Bearer JWT en Swagger
@UseGuards(JwtAuthGuard, PermissionsGuard) // exige JWT y valida permisos RBAC
@Controller('appointments') // prefijo de ruta /api/v1/appointments
export class AppointmentsController {
  constructor(
    private readonly getAppointmentsService: GetAppointmentsService,
    private readonly getAppointmentMetricsService: GetAppointmentMetricsService,
    private readonly getAppointmentByIdService: GetAppointmentByIdService,
    private readonly createAppointmentService: CreateAppointmentService,
    private readonly updateAppointmentService: UpdateAppointmentService,
    private readonly updateAppointmentStatusService: UpdateAppointmentStatusService,
    private readonly deleteAppointmentService: DeleteAppointmentService,
    private readonly recordAppointmentPaymentService: RecordAppointmentPaymentService,
  ) {}

  // Ruta GET /appointments/metrics para obtener métricas de citas e ingresos filtrables por sede.
  @Get('metrics') // define ruta GET /appointments/metrics
  @RequirePermissions('appointments:read') // exige permiso RBAC appointments:read
  @ApiOperation({ summary: 'Get appointment metrics for the organization' }) // resumen del endpoint en Swagger
  @ApiQuery({ name: 'idHeadquarter', required: false, type: String }) // documenta query opcional idHeadquarter en Swagger
  @ApiOkResponse({ type: AppointmentMetricsResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  getMetrics(
    @CurrentUser() user: JwtPayload,
    @Query('idHeadquarter', new ParseUUIDPipe({ optional: true }))
    idHeadquarter?: string,
  ): Promise<AppointmentMetricsResponseDto> {
    return this.getAppointmentMetricsService.execute(user, idHeadquarter);
  }

  // Ruta GET /appointments para listar citas paginadas/calendario con totales derivados de v_appointment_summaries.
  @Get() // define ruta GET /appointments
  @RequirePermissions('appointments:read') // exige permiso RBAC appointments:read
  @ApiOperation({ summary: 'List appointments with pagination and filters' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ description: 'Paginated enriched appointments' }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: AppointmentsQueryDto,
  ): Promise<ResponseDataPaginated<AppointmentEnrichedResponseDto>> {
    return this.getAppointmentsService.execute(user, query);
  }

  // Ruta GET /appointments/:id para obtener el detalle enriquecido de una cita con servicios y pagos.
  @Get(':id') // define ruta GET /appointments/:id
  @RequirePermissions('appointments:read') // exige permiso RBAC appointments:read
  @ApiOperation({ summary: 'Get enriched appointment details' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AppointmentEnrichedResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Appointment not found' }) // documenta error 404 en Swagger
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.getAppointmentByIdService.execute(user, id);
  }

  // Ruta POST /appointments para agendar una cita multi-servicio validando disponibilidad y precios por sede.
  @Post() // define ruta POST /appointments
  @RequirePermissions('appointments:create') // exige permiso RBAC appointments:create
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({ summary: 'Create a multi-service appointment with availability checks' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: AppointmentEnrichedResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiConflictResponse({
    description: 'Headquarter closure, staff time off, or overlapping appointment',
  }) // documenta error 409 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or time range' }) // documenta error 400 en Swagger
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateAppointmentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.createAppointmentService.execute(user, dto);
  }

  // Ruta PATCH /appointments/:id para reagendar o modificar staff, notas y servicios de una cita.
  @Patch(':id') // define ruta PATCH /appointments/:id
  @RequirePermissions('appointments:update') // exige permiso RBAC appointments:update
  @ApiOperation({ summary: 'Update appointment schedule, staff, notes or service items' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AppointmentEnrichedResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Appointment not found' }) // documenta error 404 en Swagger
  @ApiConflictResponse({ description: 'Availability conflict' }) // documenta error 409 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or time range' }) // documenta error 400 en Swagger
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppointmentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.updateAppointmentService.execute(user, id, dto);
  }

  // Ruta PATCH /appointments/:id/status para cambiar el estado operativo de una cita (confirmada, cancelada, etc.).
  @Patch(':id/status') // define ruta PATCH /appointments/:id/status
  @RequirePermissions('appointments:update') // exige permiso RBAC appointments:update
  @ApiOperation({ summary: 'Update appointment operational status' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AppointmentEnrichedResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Appointment not found' }) // documenta error 404 en Swagger
  updateStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.updateAppointmentStatusService.execute(user, id, dto);
  }

  // Ruta DELETE /appointments/:id para eliminar una cita sin pagos registrados (si tiene pagos exige cancelar).
  @Delete(':id') // define ruta DELETE /appointments/:id
  @RequirePermissions('appointments:delete') // exige permiso RBAC appointments:delete
  @HttpCode(HttpStatus.NO_CONTENT) // responde con código HTTP 204 sin cuerpo
  @ApiOperation({ summary: 'Delete an appointment without recorded payments' }) // resumen del endpoint en Swagger
  @ApiNoContentResponse({ description: 'Appointment deleted' }) // documenta respuesta 204 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Appointment not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({
    description: 'Appointment has recorded payments; cancel instead',
  }) // documenta error 400 en Swagger
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.deleteAppointmentService.execute(user, id);
  }

  // Ruta POST /appointments/:id/payments para registrar un cobro o reembolso y recalcular el estado de pago.
  @Post(':id/payments') // define ruta POST /appointments/:id/payments
  @RequirePermissions('appointments:update') // exige permiso RBAC appointments:update
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({ summary: 'Record a payment or refund for an appointment' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: AppointmentEnrichedResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Appointment not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({
    description: 'Invalid amount or refund exceeds net paid amount',
  }) // documenta error 400 en Swagger
  recordPayment(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePaymentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.recordAppointmentPaymentService.execute(user, id, dto);
  }
}
