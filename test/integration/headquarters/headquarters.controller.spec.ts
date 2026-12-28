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
import { HeadquartersController } from '@modules/headquarters/controllers/headquarters.controller.js';
import { CreateHeadquarterClosureService } from '@modules/headquarters/services/create-headquarter-closure.service.js';
import { CreateHeadquarterService } from '@modules/headquarters/services/create-headquarter.service.js';
import { DeleteHeadquarterClosureService } from '@modules/headquarters/services/delete-headquarter-closure.service.js';
import { DeleteHeadquarterService } from '@modules/headquarters/services/delete-headquarter.service.js';
import { GetHeadquarterByIdService } from '@modules/headquarters/services/get-headquarter-by-id.service.js';
import { GetHeadquarterClosuresService } from '@modules/headquarters/services/get-headquarter-closures.service.js';
import { GetHeadquartersService } from '@modules/headquarters/services/get-headquarters.service.js';
import { UpdateHeadquarterService } from '@modules/headquarters/services/update-headquarter.service.js';

describe('HeadquartersController (integration)', () => {
  const TEST_JWT_SECRET = 'hq-integration-test-jwt-secret-key-1234567890';
  const SAMPLE_HQ_UUID = '11111111-1111-4111-8111-111111111111';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;
  let getHeadquartersMock: { execute: ReturnType<typeof vi.fn> };
  let createHeadquarterMock: { execute: ReturnType<typeof vi.fn> };
  let createClosureMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  beforeEach(async () => {
    dataSourceQueryMock = vi.fn();
    getHeadquartersMock = { execute: vi.fn() };
    createHeadquarterMock = { execute: vi.fn() };
    createClosureMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [HeadquartersController],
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
        { provide: GetHeadquartersService, useValue: getHeadquartersMock },
        {
          provide: GetHeadquarterByIdService,
          useValue: { execute: vi.fn() },
        },
        { provide: CreateHeadquarterService, useValue: createHeadquarterMock },
        { provide: UpdateHeadquarterService, useValue: { execute: vi.fn() } },
        { provide: DeleteHeadquarterService, useValue: { execute: vi.fn() } },
        {
          provide: GetHeadquarterClosuresService,
          useValue: { execute: vi.fn() },
        },
        {
          provide: CreateHeadquarterClosureService,
          useValue: createClosureMock,
        },
        {
          provide: DeleteHeadquarterClosureService,
          useValue: { execute: vi.fn() },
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

  describe('GET /api/v1/headquarters', () => {
    it('returns 401 without JWT', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/headquarters')
        .expect(401);
    });

    it('returns 403 when staff lacks headquarters:read permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'dashboard:read' }]);

      await request(app.getHttpServer())
        .get('/api/v1/headquarters')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('returns 200 with paginated camelCase response when authorized', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:read' },
      ]);

      const paginatedResponse = {
        docs: [
          {
            id: SAMPLE_HQ_UUID,
            idOrganization: 'org-uuid-1',
            name: 'Sede Matriz',
            slug: 'sede-matriz',
            isMain: true,
            status: 'active',
            timezone: 'America/Mexico_City',
            email: 'matriz@clinica.com',
            phone: '+525512345678',
            whatsapp: null,
            imageUrl: null,
            street: 'Av. Reforma 100',
            extNumber: '100',
            intNumber: null,
            neighborhood: 'Juárez',
            city: 'Ciudad de México',
            state: 'CDMX',
            zipCode: '06600',
            countryCode: 'MX',
            latitude: null,
            longitude: null,
            schedules: [],
            createdAt: '2026-04-20T10:00:00.000Z',
            updatedAt: '2026-04-20T10:00:00.000Z',
          },
        ],
        totalDocs: 1,
        totalPages: 1,
        page: 1,
        limit: 10,
        hasNextPage: false,
        hasPrevPage: false,
        prevPage: null,
        nextPage: null,
      };
      getHeadquartersMock.execute.mockResolvedValueOnce(paginatedResponse);

      const response = await request(app.getHttpServer())
        .get('/api/v1/headquarters?page=1&limit=10')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(paginatedResponse);
      expect(getHeadquartersMock.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /api/v1/headquarters', () => {
    it('returns 403 when staff lacks headquarters:create permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:read' },
      ]);

      await request(app.getHttpServer())
        .post('/api/v1/headquarters')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Sucursal Norte',
          street: 'Av. Insurgentes 50',
          city: 'Ciudad de México',
          state: 'CDMX',
          zipCode: '06700',
        })
        .expect(403);
    });

    it('returns 400 on invalid DTO or non-whitelisted properties', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:create' },
      ]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/headquarters')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'A',
          organizationId: 'injected-tenant-id',
        })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(Array.isArray(response.body.message)).toBe(true);
      expect(createHeadquarterMock.execute).not.toHaveBeenCalled();
    });

    it('returns 201 when payload and permissions are valid', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:create' },
      ]);

      const createdResponse = {
        id: SAMPLE_HQ_UUID,
        idOrganization: 'org-uuid-1',
        name: 'Sucursal Roma Norte',
        slug: 'sucursal-roma-norte',
        isMain: false,
        status: 'active',
        timezone: 'America/Mexico_City',
        email: null,
        phone: null,
        whatsapp: null,
        imageUrl: null,
        street: 'Calle Orizaba 123',
        extNumber: null,
        intNumber: null,
        neighborhood: null,
        city: 'Ciudad de México',
        state: 'CDMX',
        zipCode: '06700',
        countryCode: 'MX',
        latitude: null,
        longitude: null,
        schedules: [],
        createdAt: '2026-04-20T10:00:00.000Z',
        updatedAt: '2026-04-20T10:00:00.000Z',
      };
      createHeadquarterMock.execute.mockResolvedValueOnce(createdResponse);

      const response = await request(app.getHttpServer())
        .post('/api/v1/headquarters')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Sucursal Roma Norte',
          street: 'Calle Orizaba 123',
          city: 'Ciudad de México',
          state: 'CDMX',
          zipCode: '06700',
        })
        .expect(201);

      expect(response.body).toEqual(createdResponse);
      expect(createHeadquarterMock.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /api/v1/headquarters/:id/closures', () => {
    it('returns 403 when staff lacks headquarters:update permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:read' },
      ]);

      await request(app.getHttpServer())
        .post(`/api/v1/headquarters/${SAMPLE_HQ_UUID}/closures`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          startsAt: '2026-12-25T00:00:00.000Z',
          endsAt: '2026-12-25T23:59:59.000Z',
          reason: 'Navidad',
        })
        .expect(403);
    });

    it('returns 201 when authorized with headquarters:update and valid payload', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'headquarters:update' },
      ]);

      const closureResponse = {
        id: '22222222-2222-4222-8222-222222222222',
        idOrganization: 'org-uuid-1',
        idHeadquarter: SAMPLE_HQ_UUID,
        startsAt: '2026-12-25T00:00:00.000Z',
        endsAt: '2026-12-25T23:59:59.000Z',
        reason: 'Navidad',
        createdAt: '2026-04-20T10:00:00.000Z',
        updatedAt: '2026-04-20T10:00:00.000Z',
      };
      createClosureMock.execute.mockResolvedValueOnce(closureResponse);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/headquarters/${SAMPLE_HQ_UUID}/closures`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          startsAt: '2026-12-25T00:00:00.000Z',
          endsAt: '2026-12-25T23:59:59.000Z',
          reason: 'Navidad',
        })
        .expect(201);

      expect(response.body).toEqual(closureResponse);
      expect(createClosureMock.execute).toHaveBeenCalledWith(
        expect.objectContaining({ organizationId: 'org-uuid-1' }),
        SAMPLE_HQ_UUID,
        {
          startsAt: '2026-12-25T00:00:00.000Z',
          endsAt: '2026-12-25T23:59:59.000Z',
          reason: 'Navidad',
        },
      );
    });
  });
});
