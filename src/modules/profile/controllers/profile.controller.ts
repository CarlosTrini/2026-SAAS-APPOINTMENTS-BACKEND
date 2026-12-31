import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiConsumes,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import {
  ProfileResponseDto,
  VerifyEmailRequestResponseDto,
} from '../dtos/profile-response.dto.js';
import { UpdateAvatarDto } from '../dtos/update-avatar.dto.js';
import { UpdateProfileDto } from '../dtos/update-profile.dto.js';
import { GetMyProfileService } from '../services/get-my-profile.service.js';
import { RequestEmailVerificationService } from '../services/request-email-verification.service.js';
import {
  MAX_AVATAR_FILE_SIZE_BYTES,
  UpdateMyAvatarService,
  type UploadedAvatarFile,
} from '../services/update-my-avatar.service.js';
import { UpdateMyProfileService } from '../services/update-my-profile.service.js';

@ApiTags('Profile') // agrupa endpoints de perfil en Swagger
@ApiBearerAuth() // indica auth Bearer JWT en Swagger
@UseGuards(JwtAuthGuard) // exige JWT válido en todas las rutas
@Controller('profile') // prefijo de ruta /api/v1/profile
export class ProfileController {
  constructor(
    private readonly getMyProfileService: GetMyProfileService,
    private readonly updateMyProfileService: UpdateMyProfileService,
    private readonly requestEmailVerificationService: RequestEmailVerificationService,
    private readonly updateMyAvatarService: UpdateMyAvatarService,
  ) {}

  // Ruta GET /profile/me para consultar el perfil completo del colaborador autenticado.
  @Get('me') // define ruta GET /profile/me
  @ApiOperation({ summary: 'Get the authenticated staff member profile' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: ProfileResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiNotFoundResponse({ description: 'Profile not found' }) // documenta error 404 en Swagger
  getMe(@CurrentUser() user: JwtPayload): Promise<ProfileResponseDto> {
    return this.getMyProfileService.execute(user);
  }

  // Ruta PATCH /profile/me para editar únicamente campos personales propios del usuario autenticado.
  @Patch('me') // define ruta PATCH /profile/me
  @ApiOperation({
    summary: 'Update editable personal fields of the authenticated profile',
  }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: ProfileResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiConflictResponse({ description: 'Email is already registered' }) // documenta error 409 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid payload' }) // documenta error 400 en Swagger
  updateMe(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    return this.updateMyProfileService.execute(user, dto);
  }

  // Ruta POST /profile/me/verify-email para solicitar un token JWT stateless de verificación de correo.
  @Post('me/verify-email') // define ruta POST /profile/me/verify-email
  @HttpCode(HttpStatus.OK) // responde con código HTTP 200
  @ApiOperation({
    summary: 'Request a stateless email verification token for own email',
  }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: VerifyEmailRequestResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiNotFoundResponse({ description: 'Profile not found' }) // documenta error 404 en Swagger
  requestEmailVerification(
    @CurrentUser() user: JwtPayload,
  ): Promise<VerifyEmailRequestResponseDto> {
    return this.requestEmailVerificationService.execute(user);
  }

  // Ruta POST /profile/me/avatar para actualizar el avatar del usuario por archivo multipart (<=2MB) o URL.
  @Post('me/avatar') // define ruta POST /profile/me/avatar
  @HttpCode(HttpStatus.OK) // responde con código HTTP 200
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_AVATAR_FILE_SIZE_BYTES },
    }),
  ) // lee archivo multipart 'file' (máx. 2 MB)
  @ApiConsumes('multipart/form-data', 'application/json') // tipos de contenido aceptados en Swagger
  @ApiOperation({
    summary: 'Update avatar via multipart upload (JPEG/PNG/WebP <= 2MB) or URL',
  }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: ProfileResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid avatar file or URL' }) // documenta error 400 en Swagger
  updateAvatar(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file?: UploadedAvatarFile,
    @Body() dto?: UpdateAvatarDto,
  ): Promise<ProfileResponseDto> {
    return this.updateMyAvatarService.execute(user, file, dto);
  }
}
