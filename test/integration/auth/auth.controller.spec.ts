import {
  Controller,
  Get,
  type INestApplication,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, type TestingModule } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { RequirePermissions } from '@common/decorators/require-permissions.decorator.js';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '@common/guards/permissions.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { AuthController } from '@modules/auth/controllers/auth.controller.js';
import type { AuthLoginResponseDto } from '@modules/auth/dtos/auth-response.dto.js';
import { ForgotPasswordService } from '@modules/auth/services/forgot-password.service.js';
import { LoginService } from '@modules/auth/services/login.service.js';
import { LogoutService } from '@modules/auth/services/logout.service.js';
import { RegisterOrganizationService } from '@modules/auth/services/register-organization.service.js';
import { ResetPasswordService } from '@modules/auth/services/reset-password.service.js';
import { VerifyEmailService } from '@modules/auth/services/verify-email.service.js';
import { JwtStrategy } from '@modules/auth/strategies/jwt.strategy.js';

@Controller('protected-test')
class ProtectedStubController {
  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('appointments:create')
  getProtected(@CurrentUser() user: JwtPayload) {
    return {
      ok: true,
      staffId: user.sub,
      organizationId: user.organizationId,
    };
  }
}

describe('AuthController & Guards (integration)', () => {
  const TEST_JWT_SECRET = 'integration-test-jwt-secret-key-1234567890';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let loginServiceMock: { execute: ReturnType<typeof vi.fn> };
  let registerServiceMock: { execute: ReturnType<typeof vi.fn> };
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    loginServiceMock = { execute: vi.fn() };
    registerServiceMock = { execute: vi.fn() };
    dataSourceQueryMock = vi.fn();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
      ],
      controllers: [AuthController, ProtectedStubController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        PermissionsGuard,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'JWT_SECRET') return TEST_JWT_SECRET;
              if (key === 'NODE_ENV') return 'test';
              return undefined;
            },
          },
        },
        {
          provide: DataSource,
          useValue: {
            query: dataSourceQueryMock,
          },
        },
        { provide: LoginService, useValue: loginServiceMock },
        LogoutService,
        {
          provide: RegisterOrganizationService,
          useValue: registerServiceMock,
        },
        { provide: ForgotPasswordService, useValue: { execute: vi.fn() } },
        { provide: ResetPasswordService, useValue: { execute: vi.fn() } },
        { provide: VerifyEmailService, useValue: { execute: vi.fn() } },
      ],
    }).compile();

    jwtService = moduleFixture.get(JwtService);

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /api/v1/auth/login returns 400 on missing fields or non-whitelisted properties', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'not-an-email',
        password: '123',
        unexpectedField: 'forbidden',
      })
      .expect(400);

    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: expect.any(Array),
      timestamp: expect.any(String),
      path: '/api/v1/auth/login',
    });
    expect(loginServiceMock.execute).not.toHaveBeenCalled();
  });

  it('POST /api/v1/auth/register returns 400 on missing fields or non-whitelisted properties', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'owner@clinica.com',
        extraField: true,
      })
      .expect(400);

    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: expect.any(Array),
      timestamp: expect.any(String),
      path: '/api/v1/auth/register',
    });
    expect(registerServiceMock.execute).not.toHaveBeenCalled();
  });

  it('POST /api/v1/auth/register accepts distinct org/hq contact fields and transforms empty strings to undefined without 400', async () => {
    const token = await jwtService.signAsync({
      sub: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'ana.garcia@clinica.com',
    } satisfies JwtPayload);

    const basePayload = {
      name: 'Ana',
      lastName: 'García',
      email: 'ana.garcia@clinica.com',
      phone: '+525512345678',
      password: 'SecurePass123!',
      organizationName: 'Clínica Dental Sonrisa',
      countryCode: 'MX',
      defaultCurrency: 'MXN',
      defaultTimezone: 'America/Mexico_City',
      headquarterName: 'Sede Matriz Polanco',
      headquarterAddress: 'Av. Presidente Masaryk 123',
      headquarterCity: 'Ciudad de México',
      headquarterState: 'CDMX',
      headquarterZipCode: '11560',
    };

    const mockRegisterResponse = {
      user: {
        id: 'staff-uuid-1',
        idOrganization: 'org-uuid-1',
        idHeadquarters: ['hq-uuid-1'],
        name: 'Ana',
        lastName: 'García',
        email: 'ana.garcia@clinica.com',
        phone: '+525512345678',
        jobPosition: 'Propietario',
        imageUrl: null,
        role: 'owner',
        status: 'active',
        emailVerified: false,
        lastSignInAt: '2026-04-20T16:00:00.000Z',
        permissions: ['organization:read', 'organization:update'],
        token,
      },
      organization: {
        id: 'org-uuid-1',
        name: 'Clínica Dental Sonrisa',
        slug: 'clinica-dental-sonrisa',
        legalName: null,
        taxId: null,
        email: 'contacto@clinica.com',
        phone: '+525500001111',
        logoUrl: null,
        defaultCurrency: 'MXN',
        defaultTimezone: 'America/Mexico_City',
        countryCode: 'MX',
        status: 'trial',
      },
      headquarter: {
        id: 'hq-uuid-1',
        idOrganization: 'org-uuid-1',
        name: 'Sede Matriz Polanco',
        slug: 'sede-matriz-polanco',
        isMain: true,
        status: 'active',
        timezone: 'America/Mexico_City',
        street: 'Av. Presidente Masaryk 123',
        city: 'Ciudad de México',
        state: 'CDMX',
        zipCode: '11560',
        countryCode: 'MX',
      },
    };

    registerServiceMock.execute.mockResolvedValue(mockRegisterResponse);

    // 1) Distinct values provided
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        ...basePayload,
        organizationEmail: '  CONTACTO@clinica.com ',
        organizationPhone: ' +525500001111 ',
        headquarterEmail: '  POLANCO@clinica.com ',
        headquarterPhone: ' +525500002222 ',
      })
      .expect(201);

    expect(registerServiceMock.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({
        organizationEmail: 'contacto@clinica.com',
        organizationPhone: '+525500001111',
        headquarterEmail: 'polanco@clinica.com',
        headquarterPhone: '+525500002222',
      }),
    );

    // 2) Empty strings transformed to undefined without 400
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        ...basePayload,
        organizationEmail: '',
        organizationPhone: '   ',
        headquarterEmail: '',
        headquarterPhone: '',
      })
      .expect(201);

    expect(registerServiceMock.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({
        organizationEmail: undefined,
        organizationPhone: undefined,
        headquarterEmail: undefined,
        headquarterPhone: undefined,
      }),
    );
  });

  it('POST /api/v1/auth/login returns 200 in camelCase without passwordHash and sets auth_token HttpOnly cookie', async () => {
    const token = await jwtService.signAsync({
      sub: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
    } satisfies JwtPayload);

    const mockResponse: AuthLoginResponseDto = {
      user: {
        id: 'staff-uuid-1',
        idOrganization: 'org-uuid-1',
        idHeadquarters: ['hq-uuid-1'],
        name: 'Ana',
        lastName: 'García',
        email: 'owner@clinica.com',
        phone: '+525512345678',
        jobPosition: 'Propietario',
        imageUrl: null,
        role: 'owner',
        status: 'active',
        emailVerified: true,
        lastSignInAt: '2026-04-20T16:00:00.000Z',
        permissions: ['dashboard:read', 'appointments:create'],
        token,
      },
      organization: {
        id: 'org-uuid-1',
        name: 'Clínica Sonrisa',
        slug: 'clinica-sonrisa',
        legalName: null,
        taxId: null,
        email: 'owner@clinica.com',
        phone: '+525512345678',
        logoUrl: null,
        defaultCurrency: 'MXN',
        defaultTimezone: 'America/Mexico_City',
        countryCode: 'MX',
        status: 'active',
      },
    };
    loginServiceMock.execute.mockResolvedValueOnce(mockResponse);

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: '  OWNER@clinica.com ',
        password: 'SecurePass123!',
      })
      .expect(200);

    expect(loginServiceMock.execute).toHaveBeenCalledWith({
      email: 'owner@clinica.com',
      password: 'SecurePass123!',
    });
    expect(response.body).toEqual(mockResponse);
    expect('passwordHash' in response.body.user).toBe(false);

    const setCookieHeader = response.headers['set-cookie'];
    const cookies = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : [setCookieHeader];
    expect(
      cookies.some(
        (cookie) =>
          typeof cookie === 'string' &&
          cookie.includes(`auth_token=${token}`) &&
          cookie.includes('HttpOnly'),
      ),
    ).toBe(true);
  });

  it('POST /api/v1/auth/logout returns 200 and clears auth_token HttpOnly cookie', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .expect(200);

    expect(response.body).toEqual({
      message: 'Sesión cerrada correctamente',
    });

    const setCookieHeader = response.headers['set-cookie'];
    const cookies = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : [setCookieHeader];
    expect(
      cookies.some(
        (cookie) =>
          typeof cookie === 'string' &&
          cookie.includes('auth_token=;') &&
          cookie.includes('Path=/') &&
          cookie.includes('HttpOnly') &&
          cookie.includes('Expires=Thu, 01 Jan 1970 00:00:00 GMT'),
      ),
    ).toBe(true);
  });

  it('returns 401 when accessing a protected route without a JWT', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/protected-test')
      .expect(401);

    expect(response.body).toEqual({
      statusCode: 401,
      error: 'UnauthorizedException',
      message: 'Unauthorized',
      timestamp: expect.any(String),
      path: '/api/v1/protected-test',
    });
  });

  it('returns 403 when JWT is valid but staff lacks the required permission in v_staff_effective_permissions', async () => {
    const token = await jwtService.signAsync({
      sub: 'staff-uuid-2',
      organizationId: 'org-uuid-1',
      role: 'employee',
      email: 'emp@clinica.com',
    } satisfies JwtPayload);

    dataSourceQueryMock.mockResolvedValueOnce([{ code: 'appointments:read' }]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/protected-test')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    expect(dataSourceQueryMock).toHaveBeenCalledWith(
      'SELECT code FROM v_staff_effective_permissions WHERE staff_id = ? AND organization_id = ?',
      ['staff-uuid-2', 'org-uuid-1'],
    );
    expect(response.body).toEqual({
      statusCode: 403,
      error: 'Forbidden',
      message: 'No tienes permisos suficientes para realizar esta acción',
      timestamp: expect.any(String),
      path: '/api/v1/protected-test',
    });
  });

  it('returns 200 when JWT is valid and staff has the required permission in v_staff_effective_permissions', async () => {
    const token = await jwtService.signAsync({
      sub: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
    } satisfies JwtPayload);

    dataSourceQueryMock.mockResolvedValueOnce([
      { code: 'dashboard:read' },
      { code: 'appointments:create' },
    ]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/protected-test')
      .set('Cookie', [`auth_token=${token}`])
      .expect(200);

    expect(dataSourceQueryMock).toHaveBeenCalledWith(
      'SELECT code FROM v_staff_effective_permissions WHERE staff_id = ? AND organization_id = ?',
      ['staff-uuid-1', 'org-uuid-1'],
    );
    expect(response.body).toEqual({
      ok: true,
      staffId: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
    });
  });
});
