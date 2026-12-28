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
import { AppointmentsController } from '@modules/appointments/controllers/appointments.controller.js';
import { CreateAppointmentService } from '@modules/appointments/services/create-appointment.service.js';
import { DeleteAppointmentService } from '@modules/appointments/services/delete-appointment.service.js';
import { GetAppointmentByIdService } from '@modules/appointments/services/get-appointment-by-id.service.js';
import { GetAppointmentMetricsService } from '@modules/appointments/services/get-appointment-metrics.service.js';
import { GetAppointmentsService } from '@modules/appointments/services/get-appointments.service.js';
import { RecordAppointmentPaymentService } from '@modules/appointments/services/record-appointment-payment.service.js';
import { UpdateAppointmentStatusService } from '@modules/appointments/services/update-appointment-status.service.js';
import { UpdateAppointmentService } from '@modules/appointments/services/update-appointment.service.js';
import { JwtStrategy } from '@modules/auth/strategies/jwt.strategy.js';

describe('AppointmentsController (integration)', () => {
  const TEST_JWT_SECRET = 'apts-integration-test-jwt-secret-1234567890';
  const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
  const CLIENT_UUID_1 = '66666666-6666-4666-8666-666666666666';
  const STAFF_UUID_1 = '33333333-3333-4333-8333-333333333333';
  const SVC_UUID_1 = '55555555-5555-4555-8555-555555555555';
  const APT_UUID_1 = '99999999-9999-4999-8999-999999999999';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;
  let getAppointmentsMock: { execute: ReturnType<typeof vi.fn> };
  let getMetricsMock: { execute: ReturnType<typeof vi.fn> };
  let getByIdMock: { execute: ReturnType<typeof vi.fn> };
  let createAppointmentMock: { execute: ReturnType<typeof vi.fn> };
  let updateStatusMock: { execute: ReturnType<typeof vi.fn> };
  let recordPaymentMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-owner-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  const buildSampleAppointment = (
    overrides: Record<string, unknown> = {},
  ) => ({
    id: APT_UUID_1,
    idOrganization: 'org-uuid-1',
    idHeadquarter: HQ_UUID_1,
    headquarterName: 'Sede Matriz',
    idClient: CLIENT_UUID_1,
    clientName: 'Sofía Ramírez',
    clientPhone: '+525512345678',
    idStaff: STAFF_UUID_1,
    staffName: 'Dr. Carlos',
    status: 'pending',
    source: 'admin',
    startAt: '2026-05-10T16:00:00.000Z',
    endAt: '2026-05-10T17:00:00.000Z',
    currency: 'MXN',
    discountPercent: 0,
    subtotalAmount: 1000,
    totalAmount: 1000,
    amountPaid: 0,
    paymentStatus: 'pending',
    totalDurationMinutes: 60,
    servicesCount: 1,
    notes: null,
    cancellationReason: null,
    cancelledAt: null,
    rescheduledFromId: null,
    items: [
      {
        id: 'item-1',
        idService: SVC_UUID_1,
        serviceName: 'Limpieza Dental',
        quantity: 1,
        unitPrice: 1000,
        unitDurationMinutes: 60,
        discountPercent: 0,
        lineTotal: 1000,
      },
    ],
    payments: [],
    createdAt: '2026-04-20T10:00:00.000Z',
    updatedAt: '2026-04-20T10:00:00.000Z',
    ...overrides,
  });

  beforeEach(async () => {
    dataSourceQueryMock = vi.fn();
    getAppointmentsMock = { execute: vi.fn() };
    getMetricsMock = { execute: vi.fn() };
    getByIdMock = { execute: vi.fn() };
    createAppointmentMock = { execute: vi.fn() };
    updateStatusMock = { execute: vi.fn() };
    recordPaymentMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AppointmentsController],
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
        { provide: GetAppointmentsService, useValue: getAppointmentsMock },
        { provide: GetAppointmentMetricsService, useValue: getMetricsMock },
        { provide: GetAppointmentByIdService, useValue: getByIdMock },
        { provide: CreateAppointmentService, useValue: createAppointmentMock },
        { provide: UpdateAppointmentService, useValue: { execute: vi.fn() } },
        {
          provide: UpdateAppointmentStatusService,
          useValue: updateStatusMock,
        },
        { provide: DeleteAppointmentService, useValue: { execute: vi.fn() } },
        {
          provide: RecordAppointmentPaymentService,
          useValue: recordPaymentMock,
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

  describe('GET /api/v1/appointments & /metrics', () => {
    it('returns 401 without JWT and 403 without appointments:read', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/appointments')
        .expect(401);

      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([{ code: 'dashboard:read' }]);

      await request(app.getHttpServer())
        .get('/api/v1/appointments')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('returns 200 in ResponseDataPaginated and GET /metrics does not collide with /:id', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValue([{ code: 'appointments:read' }]);

      const paginated = {
        docs: [buildSampleAppointment()],
        totalDocs: 1,
        totalPages: 1,
        page: 1,
        limit: 10,
        hasNextPage: false,
        hasPrevPage: false,
        prevPage: null,
        nextPage: null,
      };
      getAppointmentsMock.execute.mockResolvedValueOnce(paginated);

      const listRes = await request(app.getHttpServer())
        .get('/api/v1/appointments?page=1&limit=10')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(listRes.body).toEqual(paginated);

      const metrics = {
        today: 4,
        pending: 2,
        confirmed: 3,
        completed: 10,
        cancelled: 1,
        noShow: 0,
      };
      getMetricsMock.execute.mockResolvedValueOnce(metrics);

      const metricsRes = await request(app.getHttpServer())
        .get('/api/v1/appointments/metrics')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(metricsRes.body).toEqual(metrics);
      expect(getByIdMock.execute).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/appointments', () => {
    it('returns 403 without appointments:create and 400 when items is empty', async () => {
      const token = await signToken();

      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'appointments:read' },
      ]);
      await request(app.getHttpServer())
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          idHeadquarter: HQ_UUID_1,
          idClient: CLIENT_UUID_1,
          idStaff: STAFF_UUID_1,
          startAt: '2026-05-10T16:00:00.000Z',
          items: [{ idService: SVC_UUID_1 }],
        })
        .expect(403);

      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'appointments:create' },
      ]);
      await request(app.getHttpServer())
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          idHeadquarter: HQ_UUID_1,
          idClient: CLIENT_UUID_1,
          idStaff: STAFF_UUID_1,
          startAt: '2026-05-10T16:00:00.000Z',
          items: [],
        })
        .expect(400);

      expect(createAppointmentMock.execute).not.toHaveBeenCalled();
    });

    it('returns 201 creating a multi-service appointment in camelCase', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'appointments:create' },
      ]);

      const created = buildSampleAppointment();
      createAppointmentMock.execute.mockResolvedValueOnce(created);

      const response = await request(app.getHttpServer())
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          idHeadquarter: HQ_UUID_1,
          idClient: CLIENT_UUID_1,
          idStaff: STAFF_UUID_1,
          startAt: '2026-05-10T16:00:00.000Z',
          endAt: '2026-05-10T17:00:00.000Z',
          items: [{ idService: SVC_UUID_1, quantity: 1 }],
        })
        .expect(201);

      expect(response.body).toEqual(created);
    });
  });

  describe('PATCH /api/v1/appointments/:id/status & POST /api/v1/appointments/:id/payments', () => {
    it('PATCH /status returns 200 with appointments:update', async () => {
      const token = await signToken();
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'appointments:update' },
      ]);

      const confirmed = buildSampleAppointment({ status: 'confirmed' });
      updateStatusMock.execute.mockResolvedValueOnce(confirmed);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/appointments/${APT_UUID_1}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'confirmed' })
        .expect(200);

      expect(response.body.status).toBe('confirmed');
    });

    it('POST /payments returns 403 without appointments:update and 201 for partial and full payments', async () => {
      const token = await signToken();

      // 403 without appointments:update
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'appointments:read' },
      ]);
      await request(app.getHttpServer())
        .post(`/api/v1/appointments/${APT_UUID_1}/payments`)
        .set('Authorization', `Bearer ${token}`)
        .send({ method: 'cash', amount: 400 })
        .expect(403);

      // 201 partial payment
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'appointments:update' },
      ]);
      recordPaymentMock.execute.mockResolvedValueOnce(
        buildSampleAppointment({ amountPaid: 400, paymentStatus: 'partial' }),
      );
      const partialRes = await request(app.getHttpServer())
        .post(`/api/v1/appointments/${APT_UUID_1}/payments`)
        .set('Authorization', `Bearer ${token}`)
        .send({ method: 'cash', amount: 400 })
        .expect(201);
      expect(partialRes.body.amountPaid).toBe(400);
      expect(partialRes.body.paymentStatus).toBe('partial');

      // 201 full payment
      dataSourceQueryMock.mockResolvedValueOnce([
        { code: 'appointments:update' },
      ]);
      recordPaymentMock.execute.mockResolvedValueOnce(
        buildSampleAppointment({ amountPaid: 1000, paymentStatus: 'paid' }),
      );
      const fullRes = await request(app.getHttpServer())
        .post(`/api/v1/appointments/${APT_UUID_1}/payments`)
        .set('Authorization', `Bearer ${token}`)
        .send({ method: 'card', amount: 600 })
        .expect(201);
      expect(fullRes.body.amountPaid).toBe(1000);
      expect(fullRes.body.paymentStatus).toBe('paid');
    });
  });
});
