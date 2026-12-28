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
import { ClientHistoryResponseDto } from '../dtos/client-history-response.dto.js';
import {
  ClientResponseDto,
  TagResponseDto,
} from '../dtos/client-response.dto.js';
import { ClientsQueryDto } from '../dtos/clients-query.dto.js';
import { CreateClientHistoryDto } from '../dtos/create-client-history.dto.js';
import { CreateClientDto } from '../dtos/create-client.dto.js';
import { UpdateClientDto } from '../dtos/update-client.dto.js';
import { CreateClientHistoryService } from '../services/create-client-history.service.js';
import { CreateClientService } from '../services/create-client.service.js';
import { DeleteClientHistoryService } from '../services/delete-client-history.service.js';
import { DeleteClientService } from '../services/delete-client.service.js';
import { GetClientByIdService } from '../services/get-client-by-id.service.js';
import { GetClientHistoryService } from '../services/get-client-history.service.js';
import { GetClientTagsService } from '../services/get-client-tags.service.js';
import { GetClientsPaginatedService } from '../services/get-clients-paginated.service.js';
import { UpdateClientService } from '../services/update-client.service.js';

@ApiTags('Clients')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('clients')
export class ClientsController {
  constructor(
    private readonly getClientTagsService: GetClientTagsService,
    private readonly getClientsPaginatedService: GetClientsPaginatedService,
    private readonly getClientByIdService: GetClientByIdService,
    private readonly createClientService: CreateClientService,
    private readonly updateClientService: UpdateClientService,
    private readonly deleteClientService: DeleteClientService,
    private readonly getClientHistoryService: GetClientHistoryService,
    private readonly createClientHistoryService: CreateClientHistoryService,
    private readonly deleteClientHistoryService: DeleteClientHistoryService,
  ) {}

  // Ruta GET /clients/tags para listar las etiquetas CRM de la organización (autocompletado).
  @Get('tags')
  @RequirePermissions('clients:read')
  @ApiOperation({ summary: 'List organization CRM tags for autocomplete' })
  @ApiOkResponse({ type: [TagResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  findTags(@CurrentUser() user: JwtPayload): Promise<TagResponseDto[]> {
    return this.getClientTagsService.execute(user);
  }

  // Ruta GET /clients para listar clientes paginados con etiquetas y estadísticas de v_client_stats.
  @Get()
  @RequirePermissions('clients:read')
  @ApiOperation({ summary: 'List clients with pagination, tags and stats' })
  @ApiOkResponse({ description: 'Paginated list of clients' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: ClientsQueryDto,
  ): Promise<ResponseDataPaginated<ClientResponseDto>> {
    return this.getClientsPaginatedService.execute(user, query);
  }

  // Ruta GET /clients/:id para obtener el detalle completo de un cliente con sus tags y estadísticas.
  @Get(':id')
  @RequirePermissions('clients:read')
  @ApiOperation({ summary: 'Get client detail with tags and stats' })
  @ApiOkResponse({ type: ClientResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Client not found' })
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ClientResponseDto> {
    return this.getClientByIdService.execute(user, id);
  }

  // Ruta POST /clients para registrar un nuevo cliente y crear/asociar sus etiquetas CRM.
  @Post()
  @RequirePermissions('clients:create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a client and upsert tags' })
  @ApiCreatedResponse({ type: ClientResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiConflictResponse({ description: 'Client email already exists' })
  @ApiBadRequestResponse({ description: 'Invalid payload or birthDate' })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateClientDto,
  ): Promise<ClientResponseDto> {
    return this.createClientService.execute(user, dto);
  }

  // Ruta PATCH /clients/:id para actualizar datos de un cliente y sincronizar sus etiquetas CRM.
  @Patch(':id')
  @RequirePermissions('clients:update')
  @ApiOperation({ summary: 'Update a client and synchronize tags' })
  @ApiOkResponse({ type: ClientResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Client not found' })
  @ApiConflictResponse({ description: 'Client email already exists' })
  @ApiBadRequestResponse({ description: 'Invalid payload or birthDate' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClientDto,
  ): Promise<ClientResponseDto> {
    return this.updateClientService.execute(user, id, dto);
  }

  // Ruta DELETE /clients/:id para aplicar soft-delete a un cliente de la organización.
  @Delete(':id')
  @RequirePermissions('clients:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a client' })
  @ApiNoContentResponse({ description: 'Client soft-deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Client not found' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.deleteClientService.execute(user, id);
  }

  // Ruta GET /clients/:id/history para listar el expediente clínico/operativo del cliente con adjuntos.
  @Get(':id/history')
  @RequirePermissions('clients:read')
  @ApiOperation({ summary: 'List clinical/operational history for a client' })
  @ApiOkResponse({ type: [ClientHistoryResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Client not found' })
  findHistory(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ClientHistoryResponseDto[]> {
    return this.getClientHistoryService.execute(user, id);
  }

  // Ruta POST /clients/:id/history para agregar un registro al expediente del cliente con archivos adjuntos.
  @Post(':id/history')
  @RequirePermissions('clients:update')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add a clinical/operational history record with attachments',
  })
  @ApiCreatedResponse({ type: ClientHistoryResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Client not found' })
  @ApiBadRequestResponse({ description: 'Invalid payload or linked resource' })
  createHistory(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateClientHistoryDto,
  ): Promise<ClientHistoryResponseDto> {
    return this.createClientHistoryService.execute(user, id, dto);
  }

  // Ruta DELETE /clients/:id/history/:historyId para eliminar un registro del expediente y sus adjuntos.
  @Delete(':id/history/:historyId')
  @RequirePermissions('clients:update')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a client history record and its attachments' })
  @ApiNoContentResponse({ description: 'History record deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Client or history record not found' })
  removeHistory(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('historyId', ParseUUIDPipe) historyId: string,
  ): Promise<void> {
    return this.deleteClientHistoryService.execute(user, id, historyId);
  }
}
