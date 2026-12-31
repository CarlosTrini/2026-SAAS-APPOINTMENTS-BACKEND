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
import { CreateHeadquarterClosureDto } from '../dtos/create-headquarter-closure.dto.js';
import { CreateHeadquarterDto } from '../dtos/create-headquarter.dto.js';
import { HeadquarterClosureResponseDto } from '../dtos/headquarter-closure-response.dto.js';
import { HeadquarterResponseDto } from '../dtos/headquarter-response.dto.js';
import { HeadquartersQueryDto } from '../dtos/headquarters-query.dto.js';
import { UpdateHeadquarterDto } from '../dtos/update-headquarter.dto.js';
import { CreateHeadquarterClosureService } from '../services/create-headquarter-closure.service.js';
import { CreateHeadquarterService } from '../services/create-headquarter.service.js';
import { DeleteHeadquarterClosureService } from '../services/delete-headquarter-closure.service.js';
import { DeleteHeadquarterService } from '../services/delete-headquarter.service.js';
import { GetHeadquarterByIdService } from '../services/get-headquarter-by-id.service.js';
import { GetHeadquarterClosuresService } from '../services/get-headquarter-closures.service.js';
import { GetHeadquartersService } from '../services/get-headquarters.service.js';
import { UpdateHeadquarterService } from '../services/update-headquarter.service.js';

@ApiTags('Headquarters') // agrupa endpoints de sedes en Swagger
@ApiBearerAuth() // indica auth Bearer JWT en Swagger
@UseGuards(JwtAuthGuard, PermissionsGuard) // exige JWT y valida permisos RBAC
@Controller('headquarters') // prefijo de ruta /api/v1/headquarters
export class HeadquartersController {
  constructor(
    private readonly getHeadquartersService: GetHeadquartersService,
    private readonly getHeadquarterByIdService: GetHeadquarterByIdService,
    private readonly createHeadquarterService: CreateHeadquarterService,
    private readonly updateHeadquarterService: UpdateHeadquarterService,
    private readonly deleteHeadquarterService: DeleteHeadquarterService,
    private readonly getHeadquarterClosuresService: GetHeadquarterClosuresService,
    private readonly createHeadquarterClosureService: CreateHeadquarterClosureService,
    private readonly deleteHeadquarterClosureService: DeleteHeadquarterClosureService,
  ) { }

  // Ruta GET /headquarters para listar sedes paginadas de la organización (restringido a sedes asignadas si no es admin).
  @Get() // define ruta GET /headquarters
  @RequirePermissions('headquarters:read') // exige permiso RBAC headquarters:read
  @ApiOperation({ summary: 'List headquarters for the current organization' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ description: 'Paginated list of headquarters' }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: HeadquartersQueryDto,
  ): Promise<ResponseDataPaginated<HeadquarterResponseDto>> {
    return this.getHeadquartersService.execute(user, query);
  }

  // Ruta GET /headquarters/:id para obtener el detalle y horarios semanales de una sede (requiere headquarters:read).
  @Get(':id') // define ruta GET /headquarters/:id
  @RequirePermissions('headquarters:read') // exige permiso RBAC headquarters:read
  @ApiOperation({ summary: 'Get headquarter details with weekly schedules' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: HeadquarterResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Headquarter not found' }) // documenta error 404 en Swagger
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HeadquarterResponseDto> {
    return this.getHeadquarterByIdService.execute(user, id);
  }

  // Ruta POST /headquarters para crear una nueva sede con horarios de atención (requiere headquarters:create).
  @Post() // define ruta POST /headquarters
  @RequirePermissions('headquarters:create') // exige permiso RBAC headquarters:create
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({ summary: 'Create a new headquarter with business hours' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: HeadquarterResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or schedule range' }) // documenta error 400 en Swagger
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateHeadquarterDto,
  ): Promise<HeadquarterResponseDto> {
    return this.createHeadquarterService.execute(user, dto);
  }

  // Ruta PATCH /headquarters/:id para actualizar datos y horarios de una sede (requiere headquarters:update).
  @Patch(':id') // define ruta PATCH /headquarters/:id
  @RequirePermissions('headquarters:update') // exige permiso RBAC headquarters:update
  @ApiOperation({ summary: 'Update a headquarter and its weekly schedules' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: HeadquarterResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Headquarter not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload or schedule range' }) // documenta error 400 en Swagger
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHeadquarterDto,
  ): Promise<HeadquarterResponseDto> {
    return this.updateHeadquarterService.execute(user, id, dto);
  }

  // Ruta DELETE /headquarters/:id para aplicar soft-delete a una sede (impide borrar la única sede activa).
  @Delete(':id') // define ruta DELETE /headquarters/:id
  @RequirePermissions('headquarters:delete') // exige permiso RBAC headquarters:delete
  @HttpCode(HttpStatus.NO_CONTENT) // responde con código HTTP 204 sin cuerpo
  @ApiOperation({ summary: 'Soft-delete a headquarter' }) // resumen del endpoint en Swagger
  @ApiNoContentResponse({ description: 'Headquarter soft-deleted' }) // documenta respuesta 204 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Headquarter not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({
    description: 'Cannot delete the only active headquarter',
  }) // documenta error 400 en Swagger
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.deleteHeadquarterService.execute(user, id);
  }

  // Ruta GET /headquarters/:id/closures para listar los cierres excepcionales de una sede. id = id de la sede
  @Get(':id/closures') // define ruta GET /headquarters/:id/closures
  @RequirePermissions('headquarters:read') // exige permiso RBAC headquarters:read
  @ApiOperation({ summary: 'List exceptional closures for a headquarter' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: [HeadquarterClosureResponseDto] }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Headquarter not found' }) // documenta error 404 en Swagger
  findClosures(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HeadquarterClosureResponseDto[]> {
    return this.getHeadquarterClosuresService.execute(user, id);
  }

  // Ruta POST /headquarters/:id/closures para registrar un cierre excepcional en una sede (requiere headquarters:update). id=id de sede
  @Post(':id/closures') // define ruta POST /headquarters/:id/closures
  @RequirePermissions('headquarters:update') // exige permiso RBAC headquarters:update
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({ summary: 'Create an exceptional closure for a headquarter' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: HeadquarterClosureResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Headquarter not found' }) // documenta error 404 en Swagger
  @ApiBadRequestResponse({ description: 'endsAt must be greater than startsAt' }) // documenta error 400 en Swagger
  createClosure(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateHeadquarterClosureDto,
  ): Promise<HeadquarterClosureResponseDto> {
    return this.createHeadquarterClosureService.execute(user, id, dto);
  }

  // Ruta DELETE /headquarters/:id/closures/:closureId para eliminar un cierre excepcional de una sede. id= id de sede
  @Delete(':id/closures/:closureId') // define ruta DELETE /headquarters/:id/closures/:closureId
  @RequirePermissions('headquarters:update') // exige permiso RBAC headquarters:update
  @HttpCode(HttpStatus.NO_CONTENT) // responde con código HTTP 204 sin cuerpo
  @ApiOperation({ summary: 'Delete an exceptional closure for a headquarter' }) // resumen del endpoint en Swagger
  @ApiNoContentResponse({ description: 'Closure deleted' }) // documenta respuesta 204 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiForbiddenResponse({ description: 'Insufficient permissions' }) // documenta error 403 en Swagger
  @ApiNotFoundResponse({ description: 'Headquarter or closure not found' }) // documenta error 404 en Swagger
  removeClosure(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('closureId', ParseUUIDPipe) closureId: string,
  ): Promise<void> {
    return this.deleteHeadquarterClosureService.execute(user, id, closureId);
  }
}
