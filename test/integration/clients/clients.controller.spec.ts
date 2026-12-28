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
import { ClientsController } from '@modules/clients/controllers/clients.controller.js';
import { CreateClientHistoryService } from '@modules/clients/services/create-client-history.service.js';
import { CreateClientService } from '@modules/clients/services/create-client.service.js';
import { DeleteClientHistoryService } from '@modules/clients/services/delete-client-history.service.js';
import { DeleteClientService } from '@modules/clients/services/delete-client.service.js';
import { GetClientByIdService } from '@modules/clients/services/get-client-by-id.service.js';
import { GetClientHistoryService } from '@modules/clients/services/get-client-history.service.js';
import { GetClientTagsService } from '@modules/clients/services/get-client-tags.service.js';
import { GetClientsPaginatedService } from '@modules/clients/services/get-clients-paginated.service.js';
import { UpdateClientService } from '@modules/clients/services/update-client.service.js';

describe('ClientsController (integration)', () => {
  const TEST_JWT_SECRET = 'clients-integration-test-jwt-secret-1234567890';
  const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
  const CLIENT_UUID_1 = '66666666-6666-4666-8666-666666666666';
  const HISTORY_UUID_1 = '77777777-7777-4777-8777-777777777777';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;
  let getTagsMock: { execute: ReturnType<typeof vi.fn> };
  let getPaginatedMock: { execute: ReturnType<typeof vi.fn> };
  let getByIdMock: { execute: ReturnType<typeof vi.fn> };
  let createClientMock: { execute: ReturnType<typeof vi.fn> };
  let createHistoryMock: { execute: ReturnType<typeof vi.fn> };
  let deleteHistoryMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-owner-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  const sampleClientResponse = {
    id: CLIENT_UUID_1,
    idOrganization: 'org-uuid-1',
    idHeadquarter: HQ_UUID_1,
    name: 'Sofía',
    lastName: 'Ramírez',
    email: 'sofia@correo.com',
    phone: '+525512345678',
    whatsapp: null,
    birthDate: '1992-05-14',
    notes: null,
    status: 'active',
    tags: ['VIP'],
    completedCount: 4,
    noShowCount: 1,
    lastVisitAt: '2026-04-10T15:00:00.000Z',
    nextAppointmentAt: '2026-05-02T16:00:00.000Z',
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-01T10:00:00.000Z',
  };

  beforeEach(async () => {
    dataSourceQueryMock = vi.fn();
    getTagsMock = { execute: vi.fn() };
    getPaginatedMock = { execute: vi.fn() };
    getByIdMock = { execute: vi.fn() };
    createClientMock = { execute: vi.fn() };
    createHistoryMock = { execute: vi.fn() };
    deleteHistoryMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [ClientsController],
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
        { provide: GetClientTagsService, useValue: getTagsMock },
        { provide: GetClientsPaginatedService, useValue: getPaginatedMock },
        { provide: GetClientByIdService, useValue: getByIdMock },
        { provide: CreateClientService, useValue: createClientMock },
        { provide: UpdateClientService, useValue: { execute: vi.fn() } },
        { provide: DeleteClientService, useValue: { execute: vi.fn() } },
        { provide: GetClientHistoryService, useValue: { execute: vi.fn() } },
        { provide: CreateClientHistoryService, useValue: createHistoryMock },
        { provide: DeleteClientHistoryService, useValue: deleteHistoryMock },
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

  describe('GET /api/v1/clients/tags', () => {
    it('returns 200 with clients:read and does not collide with /:id', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:read' }]);

      const tags = [{ id: 'tag-1', name: 'VIP', color: '#F59E0B' }];
      getTagsMock.execute.mockResolvedValueOnce(tags);

      const response = await request(app.getHttpServer())
        .get('/api/v1/clients/tags')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(tags);
      expect(getByIdMock.execute).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/clients', () => {
    it('returns 401 without JWT', async () => {
      await request(app.getHttpServer()).get('/api/v1/clients').expect(401);
    });

    it('returns 403 without clients:read permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'dashboard:read' }]);

      await request(app.getHttpServer())
        .get('/api/v1/clients')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('returns 200 in ResponseDataPaginated format with tags and stats', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:read' }]);

      const paginated = {
        docs: [sampleClientResponse],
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
        .get('/api/v1/clients?page=1&limit=10')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(paginated);
      expect(response.body.docs[0].completedCount).toBe(4);
      expect(response.body.docs[0].noShowCount).toBe(1);
      expect(response.body.docs[0].lastVisitAt).toBe(
        '2026-04-10T15:00:00.000Z',
      );
      expect(response.body.docs[0].nextAppointmentAt).toBe(
        '2026-05-02T16:00:00.000Z',
      );
    });
  });

  describe('POST /api/v1/clients', () => {
    it('returns 403 without clients:create permission', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:read' }]);

      await request(app.getHttpServer())
        .post('/api/v1/clients')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Sofía',
          lastName: 'Ramírez',
          phone: '+525512345678',
        })
        .expect(403);
    });

    it('returns 400 on invalid DTO or non-whitelisted properties', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:create' }]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/clients')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'S',
          organizationId: 'injected-org-id',
        })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(createClientMock.execute).not.toHaveBeenCalled();
    });

    it('returns 201 with valid payload', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:create' }]);
      createClientMock.execute.mockResolvedValueOnce(sampleClientResponse);

      const response = await request(app.getHttpServer())
        .post('/api/v1/clients')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Sofía',
          lastName: 'Ramírez',
          email: 'sofia@correo.com',
          phone: '+525512345678',
          birthDate: '1992-05-14',
          tags: ['VIP'],
        })
        .expect(201);

      expect(response.body).toEqual(sampleClientResponse);
    });
  });

  describe('POST /api/v1/clients/:id/history & DELETE /api/v1/clients/:id/history/:historyId', () => {
    it('returns 403 without clients:update and 201 with attachments when authorized', async () => {
      const token = await signToken();

      // 403 without clients:update
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:read' }]);
      await request(app.getHttpServer())
        .post(`/api/v1/clients/${CLIENT_UUID_1}/history`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          idHeadquarter: HQ_UUID_1,
          title: 'Consulta',
          description: 'Revisión general',
        })
        .expect(403);

      // 201 with clients:update and attachments[]
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:update' }]);
      const createdHistory = {
        id: HISTORY_UUID_1,
        idOrganization: 'org-uuid-1',
        idHeadquarter: HQ_UUID_1,
        idClient: CLIENT_UUID_1,
        idStaff: 'staff-owner-1',
        staffName: 'Ana García',
        idAppointment: null,
        idService: null,
        title: 'Consulta',
        description: 'Revisión general',
        notes: null,
        nextVisitRecommendation: null,
        performedAt: '2026-04-20T10:00:00.000Z',
        attachments: [
          {
            id: 'att-1',
            fileUrl: 'https://cdn.clinica.com/rx.jpg',
            mimeType: 'image/jpeg',
            caption: 'RX',
            sortOrder: 0,
            createdAt: '2026-04-20T10:00:00.000Z',
          },
        ],
        createdAt: '2026-04-20T10:00:00.000Z',
        updatedAt: '2026-04-20T10:00:00.000Z',
      };
      createHistoryMock.execute.mockResolvedValueOnce(createdHistory);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/clients/${CLIENT_UUID_1}/history`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          idHeadquarter: HQ_UUID_1,
          title: 'Consulta',
          description: 'Revisión general',
          attachments: [
            {
              fileUrl: 'https://cdn.clinica.com/rx.jpg',
              mimeType: 'image/jpeg',
              caption: 'RX',
              sortOrder: 0,
            },
          ],
        })
        .expect(201);

      expect(response.body).toEqual(createdHistory);
    });

    it('DELETE /api/v1/clients/:id/history/:historyId returns 204 when authorized', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'clients:update' }]);
      deleteHistoryMock.execute.mockResolvedValueOnce(undefined);

      await request(app.getHttpServer())
        .delete(`/api/v1/clients/${CLIENT_UUID_1}/history/${HISTORY_UUID_1}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(204);

      expect(deleteHistoryMock.execute).toHaveBeenCalledWith(
        expect.objectContaining({ organizationId: 'org-uuid-1' }),
        CLIENT_UUID_1,
        HISTORY_UUID_1,
      );
    });
  });
});
