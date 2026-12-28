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

@ApiTags('Appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('appointments')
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
  @Get('metrics')
  @RequirePermissions('appointments:read')
  @ApiOperation({ summary: 'Get appointment metrics for the organization' })
  @ApiQuery({ name: 'idHeadquarter', required: false, type: String })
  @ApiOkResponse({ type: AppointmentMetricsResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  getMetrics(
    @CurrentUser() user: JwtPayload,
    @Query('idHeadquarter', new ParseUUIDPipe({ optional: true }))
    idHeadquarter?: string,
  ): Promise<AppointmentMetricsResponseDto> {
    return this.getAppointmentMetricsService.execute(user, idHeadquarter);
  }

  // Ruta GET /appointments para listar citas paginadas/calendario con totales derivados de v_appointment_summaries.
  @Get()
  @RequirePermissions('appointments:read')
  @ApiOperation({ summary: 'List appointments with pagination and filters' })
  @ApiOkResponse({ description: 'Paginated enriched appointments' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: AppointmentsQueryDto,
  ): Promise<ResponseDataPaginated<AppointmentEnrichedResponseDto>> {
    return this.getAppointmentsService.execute(user, query);
  }

  // Ruta GET /appointments/:id para obtener el detalle enriquecido de una cita con servicios y pagos.
  @Get(':id')
  @RequirePermissions('appointments:read')
  @ApiOperation({ summary: 'Get enriched appointment details' })
  @ApiOkResponse({ type: AppointmentEnrichedResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.getAppointmentByIdService.execute(user, id);
  }

  // Ruta POST /appointments para agendar una cita multi-servicio validando disponibilidad y precios por sede.
  @Post()
  @RequirePermissions('appointments:create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a multi-service appointment with availability checks' })
  @ApiCreatedResponse({ type: AppointmentEnrichedResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiConflictResponse({
    description: 'Headquarter closure, staff time off, or overlapping appointment',
  })
  @ApiBadRequestResponse({ description: 'Invalid payload or time range' })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateAppointmentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.createAppointmentService.execute(user, dto);
  }

  // Ruta PATCH /appointments/:id para reagendar o modificar staff, notas y servicios de una cita.
  @Patch(':id')
  @RequirePermissions('appointments:update')
  @ApiOperation({ summary: 'Update appointment schedule, staff, notes or service items' })
  @ApiOkResponse({ type: AppointmentEnrichedResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  @ApiConflictResponse({ description: 'Availability conflict' })
  @ApiBadRequestResponse({ description: 'Invalid payload or time range' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppointmentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.updateAppointmentService.execute(user, id, dto);
  }

  // Ruta PATCH /appointments/:id/status para cambiar el estado operativo de una cita (confirmada, cancelada, etc.).
  @Patch(':id/status')
  @RequirePermissions('appointments:update')
  @ApiOperation({ summary: 'Update appointment operational status' })
  @ApiOkResponse({ type: AppointmentEnrichedResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  updateStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.updateAppointmentStatusService.execute(user, id, dto);
  }

  // Ruta DELETE /appointments/:id para eliminar una cita sin pagos registrados (si tiene pagos exige cancelar).
  @Delete(':id')
  @RequirePermissions('appointments:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an appointment without recorded payments' })
  @ApiNoContentResponse({ description: 'Appointment deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  @ApiBadRequestResponse({
    description: 'Appointment has recorded payments; cancel instead',
  })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.deleteAppointmentService.execute(user, id);
  }

  // Ruta POST /appointments/:id/payments para registrar un cobro o reembolso y recalcular el estado de pago.
  @Post(':id/payments')
  @RequirePermissions('appointments:update')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record a payment or refund for an appointment' })
  @ApiCreatedResponse({ type: AppointmentEnrichedResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  @ApiBadRequestResponse({
    description: 'Invalid amount or refund exceeds net paid amount',
  })
  recordPayment(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePaymentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    return this.recordAppointmentPaymentService.execute(user, id, dto);
  }
}
