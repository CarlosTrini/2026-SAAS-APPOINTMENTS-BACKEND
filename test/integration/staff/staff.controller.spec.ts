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
import { StaffController } from '@modules/staff/controllers/staff.controller.js';
import { CreateStaffTimeOffService } from '@modules/staff/services/create-staff-time-off.service.js';
import { CreateStaffService } from '@modules/staff/services/create-staff.service.js';
import { DeleteStaffTimeOffService } from '@modules/staff/services/delete-staff-time-off.service.js';
import { DeleteStaffService } from '@modules/staff/services/delete-staff.service.js';
import { GetStaffByIdService } from '@modules/staff/services/get-staff-by-id.service.js';
import { GetStaffMetricsService } from '@modules/staff/services/get-staff-metrics.service.js';
import { GetStaffPaginatedService } from '@modules/staff/services/get-staff-paginated.service.js';
import { GetStaffTimeOffService } from '@modules/staff/services/get-staff-time-off.service.js';
import { UpdateStaffService } from '@modules/staff/services/update-staff.service.js';

describe('StaffController (integration)', () => {
  const TEST_JWT_SECRET = 'staff-integration-test-jwt-secret-key-1234567890';
  const SAMPLE_STAFF_UUID = '33333333-3333-4333-8333-333333333333';
  const SAMPLE_HQ_UUID = '11111111-1111-4111-8111-111111111111';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;
  let getStaffPaginatedMock: { execute: ReturnType<typeof vi.fn> };
  let getStaffMetricsMock: { execute: ReturnType<typeof vi.fn> };
  let getStaffByIdMock: { execute: ReturnType<typeof vi.fn> };
  let createStaffMock: { execute: ReturnType<typeof vi.fn> };
  let deleteStaffMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-owner-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  const sampleStaffResponse = {
    id: SAMPLE_STAFF_UUID,
    idOrganization: 'org-uuid-1',
    name: 'Carlos',
    lastName: 'Mendoza',
    email: 'carlos@clinica.com',
    phone: '+525512345678',
    role: 'employee',
    status: 'active',
    effectiveStatus: 'active',
    currentTimeOff: null,
    jobPosition: 'Especialista',
    imageUrl: null,
    emailVerified: false,
    lastSignInAt: null,
    idHeadquarters: [SAMPLE_HQ_UUID],
    permissions: ['appointments:read'],
    schedules: [],
    emergencyContactName: null,
    emergencyContactPhone: null,
    street: null,
    city: null,
    state: null,
    zipCode: null,
    countryCode: 'MX',
    hiredAt: null,
    terminatedAt: null,
    createdAt: '2026-04-20T10:00:00.000Z',
    updatedAt: '2026-04-20T10:00:00.000Z',
  };

  beforeEach(async () => {
    dataSourceQueryMock = vi.fn();
    getStaffPaginatedMock = { execute: vi.fn() };
    getStaffMetricsMock = { execute: vi.fn() };
    getStaffByIdMock = { execute: vi.fn() };
    createStaffMock = { execute: vi.fn() };
    deleteStaffMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [StaffController],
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
        { provide: GetStaffPaginatedService, useValue: getStaffPaginatedMock },
        { provide: GetStaffMetricsService, useValue: getStaffMetricsMock },
        { provide: GetStaffByIdService, useValue: getStaffByIdMock },
        { provide: CreateStaffService, useValue: createStaffMock },
        { provide: UpdateStaffService, useValue: { execute: vi.fn() } },
        { provide: DeleteStaffService, useValue: deleteStaffMock },
        { provide: GetStaffTimeOffService, useValue: { execute: vi.fn() } },
        { provide: CreateStaffTimeOffService, useValue: { execute: vi.fn() } },
        { provide: DeleteStaffTimeOffService, useValue: { execute: vi.fn() } },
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

  describe('GET /api/v1/staff', () => {
    it('returns 401 without JWT', async () => {
      await request(app.getHttpServer()).get('/api/v1/staff').expect(401);
    });

    it('returns 403 without staff:read permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'dashboard:read' }]);

      await request(app.getHttpServer())
        .get('/api/v1/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('returns 200 in ResponseDataPaginated format and never exposes passwordHash', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'staff:read' }]);

      const paginated = {
        docs: [sampleStaffResponse],
        totalDocs: 1,
        totalPages: 1,
        page: 1,
        limit: 10,
        hasNextPage: false,
        hasPrevPage: false,
        prevPage: null,
        nextPage: null,
      };
      getStaffPaginatedMock.execute.mockResolvedValueOnce(paginated);

      const response = await request(app.getHttpServer())
        .get('/api/v1/staff?page=1&limit=10')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(paginated);
      expect('passwordHash' in response.body.docs[0]).toBe(false);
    });
  });

  describe('GET /api/v1/staff/metrics', () => {
    it('returns 200 with staff:read and does not collide with /:id', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'staff:read' }]);

      const metrics = {
        totalStaff: 10,
        activeStaff: 7,
        onVacationStaff: 2,
        inactiveStaff: 1,
      };
      getStaffMetricsMock.execute.mockResolvedValueOnce(metrics);

      const response = await request(app.getHttpServer())
        .get('/api/v1/staff/metrics')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(metrics);
      expect(getStaffMetricsMock.execute).toHaveBeenCalledTimes(1);
      expect(getStaffByIdMock.execute).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/staff', () => {
    it('returns 403 without staff:create permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'staff:read' }]);

      await request(app.getHttpServer())
        .post('/api/v1/staff')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Carlos',
          lastName: 'Mendoza',
          email: 'carlos@clinica.com',
          role: 'employee',
          idHeadquarters: [SAMPLE_HQ_UUID],
        })
        .expect(403);
    });

    it('returns 400 on invalid DTO or non-whitelisted properties', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'staff:create' }]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/staff')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'C',
          email: 'not-an-email',
          organizationId: 'injected-org-id',
        })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(Array.isArray(response.body.message)).toBe(true);
      expect(createStaffMock.execute).not.toHaveBeenCalled();
    });

    it('returns 201 without passwordHash when payload and permissions are valid', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'staff:create' }]);
      createStaffMock.execute.mockResolvedValueOnce(sampleStaffResponse);

      const response = await request(app.getHttpServer())
        .post('/api/v1/staff')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Carlos',
          lastName: 'Mendoza',
          email: 'CARLOS@clinica.com',
          role: 'employee',
          idHeadquarters: [SAMPLE_HQ_UUID],
        })
        .expect(201);

      expect(response.body).toEqual(sampleStaffResponse);
      expect('passwordHash' in response.body).toBe(false);
    });
  });

  describe('DELETE /api/v1/staff/:id', () => {
    it('returns 403 without staff:delete permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'staff:read' }]);

      await request(app.getHttpServer())
        .delete(`/api/v1/staff/${SAMPLE_STAFF_UUID}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('returns 204 when staff:delete permission is present', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'staff:delete' }]);
      deleteStaffMock.execute.mockResolvedValueOnce(undefined);

      await request(app.getHttpServer())
        .delete(`/api/v1/staff/${SAMPLE_STAFF_UUID}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(204);

      expect(deleteStaffMock.execute).toHaveBeenCalledWith(
        expect.objectContaining({ organizationId: 'org-uuid-1' }),
        SAMPLE_STAFF_UUID,
      );
    });
  });
});
