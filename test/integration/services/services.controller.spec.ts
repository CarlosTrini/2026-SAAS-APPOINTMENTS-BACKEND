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
import { ServicesController } from '@modules/services/controllers/services.controller.js';
import { CreateServiceCategoryService } from '@modules/services/services/create-service-category.service.js';
import { CreateServiceService } from '@modules/services/services/create-service.service.js';
import { DeleteServiceService } from '@modules/services/services/delete-service.service.js';
import { GetServiceByIdService } from '@modules/services/services/get-service-by-id.service.js';
import { GetServiceCategoriesService } from '@modules/services/services/get-service-categories.service.js';
import { GetServiceMetricsService } from '@modules/services/services/get-service-metrics.service.js';
import { GetServicesPaginatedService } from '@modules/services/services/get-services-paginated.service.js';
import { UpdateServiceService } from '@modules/services/services/update-service.service.js';

describe('ServicesController (integration)', () => {
  const TEST_JWT_SECRET = 'services-integration-test-jwt-secret-1234567890';
  const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
  const CAT_UUID_1 = '44444444-4444-4444-8444-444444444444';
  const SVC_UUID_1 = '55555555-5555-4555-8555-555555555555';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;
  let getCategoriesMock: { execute: ReturnType<typeof vi.fn> };
  let getMetricsMock: { execute: ReturnType<typeof vi.fn> };
  let getPaginatedMock: { execute: ReturnType<typeof vi.fn> };
  let getByIdMock: { execute: ReturnType<typeof vi.fn> };
  let createServiceMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-owner-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  const sampleServiceResponse = {
    id: SVC_UUID_1,
    idOrganization: 'org-uuid-1',
    categoryId: CAT_UUID_1,
    categoryName: 'Odontología General',
    name: 'Limpieza Dental',
    description: 'Limpieza profunda',
    price: 800,
    discountPercent: 10,
    finalPrice: 720,
    durationMinutes: 45,
    imageUrl: null,
    isAvailable: true,
    idHeadquarters: [HQ_UUID_1],
    idStaff: [],
    priceOverrides: { [HQ_UUID_1]: 850 },
    createdAt: '2026-04-20T10:00:00.000Z',
    updatedAt: '2026-04-20T10:00:00.000Z',
  };

  beforeEach(async () => {
    dataSourceQueryMock = vi.fn();
    getCategoriesMock = { execute: vi.fn() };
    getMetricsMock = { execute: vi.fn() };
    getPaginatedMock = { execute: vi.fn() };
    getByIdMock = { execute: vi.fn() };
    createServiceMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [ServicesController],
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
        { provide: GetServiceCategoriesService, useValue: getCategoriesMock },
        {
          provide: CreateServiceCategoryService,
          useValue: { execute: vi.fn() },
        },
        { provide: GetServicesPaginatedService, useValue: getPaginatedMock },
        { provide: GetServiceMetricsService, useValue: getMetricsMock },
        { provide: GetServiceByIdService, useValue: getByIdMock },
        { provide: CreateServiceService, useValue: createServiceMock },
        { provide: UpdateServiceService, useValue: { execute: vi.fn() } },
        { provide: DeleteServiceService, useValue: { execute: vi.fn() } },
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

  describe('GET /api/v1/services', () => {
    it('returns 401 without JWT', async () => {
      await request(app.getHttpServer()).get('/api/v1/services').expect(401);
    });

    it('returns 403 without services:read permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'dashboard:read' }]);

      await request(app.getHttpServer())
        .get('/api/v1/services')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('returns 200 with filters (idHeadquarter, categoryId, isAvailable=true) in ResponseDataPaginated camelCase', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'services:read' }]);

      const paginated = {
        docs: [sampleServiceResponse],
        totalDocs: 1,
        totalPages: 1,
        page: 1,
        limit: 10,
        hasNextPage: false,
        hasPrevPage: false,
        prevPage: null,
        nextPage: null,
      };
      getPaginatedMock.execute.mockResolvedValueOnce(paginated);

      const response = await request(app.getHttpServer())
        .get(
          `/api/v1/services?idHeadquarter=${HQ_UUID_1}&categoryId=${CAT_UUID_1}&isAvailable=true`,
        )
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(paginated);
      expect(getPaginatedMock.execute).toHaveBeenCalledWith(
        expect.objectContaining({ organizationId: 'org-uuid-1' }),
        expect.objectContaining({
          idHeadquarter: HQ_UUID_1,
          categoryId: CAT_UUID_1,
          isAvailable: true,
        }),
      );
    });
  });

  describe('GET /api/v1/services/categories & /metrics', () => {
    it('returns 200 for /categories and /metrics without colliding with /:id', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValue([{ code: 'services:read' }]);

      const categories = [
        {
          id: CAT_UUID_1,
          idOrganization: 'org-uuid-1',
          name: 'Odontología General',
          sortOrder: 0,
          createdAt: '2026-04-20T10:00:00.000Z',
          updatedAt: '2026-04-20T10:00:00.000Z',
        },
      ];
      getCategoriesMock.execute.mockResolvedValueOnce(categories);

      const catRes = await request(app.getHttpServer())
        .get('/api/v1/services/categories')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(catRes.body).toEqual(categories);

      const metrics = {
        total: 5,
        available: 4,
        unavailable: 1,
        averagePrice: 700,
        averageDuration: 45,
        byCategory: [],
      };
      getMetricsMock.execute.mockResolvedValueOnce(metrics);

      const metricsRes = await request(app.getHttpServer())
        .get('/api/v1/services/metrics')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(metricsRes.body).toEqual(metrics);

      expect(getByIdMock.execute).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/services', () => {
    it('returns 403 without services:create permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'services:read' }]);

      await request(app.getHttpServer())
        .post('/api/v1/services')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Limpieza Dental',
          price: 800,
          durationMinutes: 45,
        })
        .expect(403);
    });

    it('returns 400 when durationMinutes = 2 or discountPercent = 120', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValue([{ code: 'services:create' }]);

      await request(app.getHttpServer())
        .post('/api/v1/services')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Limpieza Dental',
          price: 800,
          durationMinutes: 2,
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/services')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Limpieza Dental',
          price: 800,
          durationMinutes: 45,
          discountPercent: 120,
        })
        .expect(400);

      expect(createServiceMock.execute).not.toHaveBeenCalled();
    });

    it('returns 201 with valid payload and priceOverrides', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'services:create' }]);
      createServiceMock.execute.mockResolvedValueOnce(sampleServiceResponse);

      const response = await request(app.getHttpServer())
        .post('/api/v1/services')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Limpieza Dental',
          categoryId: CAT_UUID_1,
          price: 800,
          discountPercent: 10,
          durationMinutes: 45,
          idHeadquarters: [HQ_UUID_1],
          priceOverrides: { [HQ_UUID_1]: 850 },
        })
        .expect(201);

      expect(response.body).toEqual(sampleServiceResponse);
      expect(createServiceMock.execute).toHaveBeenCalledTimes(1);
    });
  });
});
