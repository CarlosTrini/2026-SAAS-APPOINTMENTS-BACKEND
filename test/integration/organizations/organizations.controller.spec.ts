import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '@common/guards/permissions.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { JwtStrategy } from '@modules/auth/strategies/jwt.strategy.js';
import { OrganizationsController } from '@modules/organizations/controllers/organizations.controller.js';
import { GetCurrentOrganizationService } from '@modules/organizations/services/get-current-organization.service.js';
import { UpdateCurrentOrganizationService } from '@modules/organizations/services/update-current-organization.service.js';

describe('OrganizationsController (integration)', () => {
  const TEST_JWT_SECRET = 'org-integration-test-jwt-secret-key-1234567890';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;
  let getCurrentOrgMock: { execute: ReturnType<typeof vi.fn> };
  let updateCurrentOrgMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-owner-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  const sampleOrgResponse = {
    id: 'org-uuid-1',
    name: 'Clínica Dental Sonrisa',
    slug: 'clinica-dental-sonrisa',
    legalName: 'Clínica Dental Sonrisa S.A. de C.V.',
    taxId: 'CDS200101ABC',
    email: 'contacto@clinica.com',
    phone: '+525512345678',
    logoUrl: null,
    defaultCurrency: 'MXN',
    defaultTimezone: 'America/Mexico_City',
    countryCode: 'MX',
    status: 'active',
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-20T10:00:00.000Z',
  };

  beforeEach(async () => {
    dataSourceQueryMock = vi.fn();
    getCurrentOrgMock = { execute: vi.fn() };
    updateCurrentOrgMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [OrganizationsController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        PermissionsGuard,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'JWT_SECRET' ? TEST_JWT_SECRET : undefined,
          },
        },
        {
          provide: DataSource,
          useValue: { query: dataSourceQueryMock },
        },
        {
          provide: GetCurrentOrganizationService,
          useValue: getCurrentOrgMock,
        },
        {
          provide: UpdateCurrentOrganizationService,
          useValue: updateCurrentOrgMock,
        },
      ],
    }).compile();

    jwtService = moduleFixture.get(JwtService);

    app = moduleFixture.createNestApplication();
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

  describe('GET /api/v1/organizations/current', () => {
    it('returns 401 without JWT', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/organizations/current')
        .expect(401);
    });

    it('returns 403 for administrator without organization:read permission', async () => {
      const token = await signToken({
        sub: 'staff-admin-1',
        role: 'administrator',
        email: 'admin@clinica.com',
      });
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:read' },
        { code: 'headquarters:update' },
      ]);

      await request(app.getHttpServer())
        .get('/api/v1/organizations/current')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      expect(getCurrentOrgMock.execute).not.toHaveBeenCalled();
    });

    it('returns 200 for owner with organization:read permission', async () => {
      const token = await signToken({ role: 'owner' });
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'organization:read' },
      ]);
      getCurrentOrgMock.execute.mockResolvedValueOnce(sampleOrgResponse);

      const response = await request(app.getHttpServer())
        .get('/api/v1/organizations/current')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(sampleOrgResponse);
      expect(getCurrentOrgMock.execute).toHaveBeenCalledWith('org-uuid-1');
    });
  });

  describe('PATCH /api/v1/organizations/current', () => {
    it('returns 403 for administrator without organization:update permission', async () => {
      const token = await signToken({
        sub: 'staff-admin-1',
        role: 'administrator',
        email: 'admin@clinica.com',
      });
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:update' },
      ]);

      await request(app.getHttpServer())
        .patch('/api/v1/organizations/current')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Nuevo Nombre' })
        .expect(403);

      expect(updateCurrentOrgMock.execute).not.toHaveBeenCalled();
    });

    it('returns 200 for owner with organization:update permission', async () => {
      const token = await signToken({ role: 'owner' });
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'organization:update' },
      ]);
      const updated = { ...sampleOrgResponse, name: 'Clínica Renovada' };
      updateCurrentOrgMock.execute.mockResolvedValueOnce(updated);

      const response = await request(app.getHttpServer())
        .patch('/api/v1/organizations/current')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '  Clínica Renovada  ' })
        .expect(200);

      expect(response.body).toEqual(updated);
      expect(updateCurrentOrgMock.execute).toHaveBeenCalledWith('org-uuid-1', {
        name: 'Clínica Renovada',
      });
    });
  });
});
