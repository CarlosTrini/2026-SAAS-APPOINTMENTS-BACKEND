import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '@common/decorators/public.decorator.js';
import type { EnvConfig } from '@config/env.schema.js';
import {
  AuthLoginResponseDto,
  AuthMessageResponseDto,
  AuthRegisterResponseDto,
} from '../dtos/auth-response.dto.js';
import { ForgotPasswordDto } from '../dtos/forgot-password.dto.js';
import { LoginDto } from '../dtos/login.dto.js';
import { RegisterOrganizationDto } from '../dtos/register-organization.dto.js';
import { ResetPasswordDto } from '../dtos/reset-password.dto.js';
import { VerifyEmailDto } from '../dtos/verify-email.dto.js';
import { ForgotPasswordService } from '../services/forgot-password.service.js';
import { LoginService } from '../services/login.service.js';
import { LogoutService } from '../services/logout.service.js';
import { RegisterOrganizationService } from '../services/register-organization.service.js';
import { ResetPasswordService } from '../services/reset-password.service.js';
import { VerifyEmailService } from '../services/verify-email.service.js';
import { AUTH_COOKIE_NAME } from '../strategies/jwt.strategy.js';

@ApiTags('Auth') // agrupa endpoints de autenticación en Swagger
@UseGuards(ThrottlerGuard) // aplica límite de peticiones (rate limit)
@Controller('auth') // prefijo de ruta /api/v1/auth
export class AuthController {
  constructor(
    private readonly loginService: LoginService,
    private readonly logoutService: LogoutService,
    private readonly registerOrganizationService: RegisterOrganizationService,
    private readonly forgotPasswordService: ForgotPasswordService,
    private readonly resetPasswordService: ResetPasswordService,
    private readonly verifyEmailService: VerifyEmailService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  // Ruta pública POST /auth/login para autenticar colaborador, emitir JWT y setear la cookie auth_token.
  @Post('login') // define ruta POST /auth/login
  @Public() // permite acceso público sin JWT
  @HttpCode(HttpStatus.OK) // responde con código HTTP 200
  @ApiOperation({ summary: 'Authenticate staff member and issue JWT' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AuthLoginResponseDto }) // documenta respuesta 200 en Swagger
  @ApiUnauthorizedResponse({ description: 'Invalid credentials or inactive account' }) // documenta error 401 en Swagger
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthLoginResponseDto> {
    const result = await this.loginService.execute(dto);
    this.setAuthCookie(res, result.user.token);
    return result;
  }

  // Ruta pública POST /auth/register para crear una organización SaaS, su sede matriz y su propietario (owner).
  @Post('register') // define ruta POST /auth/register
  @Public() // permite acceso público sin JWT
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @ApiOperation({
    summary: 'Register a new SaaS organization, main headquarter, and owner',
  }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: AuthRegisterResponseDto }) // documenta respuesta 201 en Swagger
  @ApiConflictResponse({ description: 'Email is already registered' }) // documenta error 409 en Swagger
  async register(
    @Body() dto: RegisterOrganizationDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthRegisterResponseDto> {
    const result = await this.registerOrganizationService.execute(dto);
    this.setAuthCookie(res, result.user.token);
    return result;
  }

  // Ruta pública POST /auth/forgot-password para generar un token JWT stateless de recuperación de contraseña.
  @Post('forgot-password') // define ruta POST /auth/forgot-password
  @Public() // permite acceso público sin JWT
  @HttpCode(HttpStatus.OK) // responde con código HTTP 200
  @ApiOperation({ summary: 'Request a stateless password reset token' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AuthMessageResponseDto }) // documenta respuesta 200 en Swagger
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<AuthMessageResponseDto> {
    return this.forgotPasswordService.execute(dto);
  }

  // Ruta pública POST /auth/reset-password para restablecer la contraseña usando el token stateless recibido.
  @Post('reset-password') // define ruta POST /auth/reset-password
  @Public() // permite acceso público sin JWT
  @HttpCode(HttpStatus.OK) // responde con código HTTP 200
  @ApiOperation({ summary: 'Reset password using a stateless JWT reset token' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AuthMessageResponseDto }) // documenta respuesta 200 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid or expired reset token' }) // documenta error 400 en Swagger
  resetPassword(
    @Body() dto: ResetPasswordDto,
  ): Promise<AuthMessageResponseDto> {
    return this.resetPasswordService.execute(dto);
  }

  // Ruta pública POST /auth/verify-email para confirmar el correo del colaborador con un token JWT stateless.
  @Post('verify-email') // define ruta POST /auth/verify-email
  @Public() // permite acceso público sin JWT
  @HttpCode(HttpStatus.OK) // responde con código HTTP 200
  @ApiOperation({ summary: 'Verify staff email using a stateless JWT token' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AuthMessageResponseDto }) // documenta respuesta 200 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid or expired verification token' }) // documenta error 400 en Swagger
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<AuthMessageResponseDto> {
    return this.verifyEmailService.execute(dto);
  }

  // Ruta pública POST /auth/logout para eliminar la cookie HttpOnly auth_token y cerrar la sesión.
  @Post('logout') // define ruta POST /auth/logout
  @Public() // permite acceso público sin JWT
  @HttpCode(HttpStatus.OK) // responde con código HTTP 200
  @ApiOperation({ summary: 'Clear HttpOnly auth cookie and close session' }) // resumen del endpoint en Swagger
  @ApiOkResponse({ type: AuthMessageResponseDto }) // documenta respuesta 200 en Swagger
  logout(
    @Res({ passthrough: true }) res: Response,
  ): AuthMessageResponseDto {
    this.clearAuthCookie(res);
    return this.logoutService.execute();
  }

  private getAuthCookieOptions() {
    const isProduction =
      this.configService.get('NODE_ENV', { infer: true }) === 'production';

    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: isProduction,
      path: '/',
    };
  }

  private setAuthCookie(res: Response, token: string): void {
    res.cookie(AUTH_COOKIE_NAME, token, this.getAuthCookieOptions());
  }

  private clearAuthCookie(res: Response): void {
    res.clearCookie(AUTH_COOKIE_NAME, this.getAuthCookieOptions());
  }
}
