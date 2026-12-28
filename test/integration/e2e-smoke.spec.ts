import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, type TestingModule } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { SYSTEM_PERMISSIONS } from '@common/constants/permissions.constant.js';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '@common/guards/permissions.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { AppointmentsController } from '@modules/appointments/controllers/appointments.controller.js';
import type { CreateAppointmentDto } from '@modules/appointments/dtos/create-appointment.dto.js';
import type { CreatePaymentDto } from '@modules/appointments/dtos/create-payment.dto.js';
import type { UpdateAppointmentStatusDto } from '@modules/appointments/dtos/update-appointment-status.dto.js';
import { CreateAppointmentService } from '@modules/appointments/services/create-appointment.service.js';
import { DeleteAppointmentService } from '@modules/appointments/services/delete-appointment.service.js';
import { GetAppointmentByIdService } from '@modules/appointments/services/get-appointment-by-id.service.js';
import { GetAppointmentMetricsService } from '@modules/appointments/services/get-appointment-metrics.service.js';
import { GetAppointmentsService } from '@modules/appointments/services/get-appointments.service.js';
import { RecordAppointmentPaymentService } from '@modules/appointments/services/record-appointment-payment.service.js';
import { UpdateAppointmentStatusService } from '@modules/appointments/services/update-appointment-status.service.js';
import { UpdateAppointmentService } from '@modules/appointments/services/update-appointment.service.js';
import { AuthController } from '@modules/auth/controllers/auth.controller.js';
import type { RegisterOrganizationDto } from '@modules/auth/dtos/register-organization.dto.js';
import { ForgotPasswordService } from '@modules/auth/services/forgot-password.service.js';
import { LoginService } from '@modules/auth/services/login.service.js';
import { LogoutService } from '@modules/auth/services/logout.service.js';
import { RegisterOrganizationService } from '@modules/auth/services/register-organization.service.js';
import { ResetPasswordService } from '@modules/auth/services/reset-password.service.js';
import { VerifyEmailService } from '@modules/auth/services/verify-email.service.js';
import { JwtStrategy } from '@modules/auth/strategies/jwt.strategy.js';
import { ClientsController } from '@modules/clients/controllers/clients.controller.js';
import type { CreateClientHistoryDto } from '@modules/clients/dtos/create-client-history.dto.js';
import type { CreateClientDto } from '@modules/clients/dtos/create-client.dto.js';
import { CreateClientHistoryService } from '@modules/clients/services/create-client-history.service.js';
import { CreateClientService } from '@modules/clients/services/create-client.service.js';
import { DeleteClientHistoryService } from '@modules/clients/services/delete-client-history.service.js';
import { DeleteClientService } from '@modules/clients/services/delete-client.service.js';
import { GetClientByIdService } from '@modules/clients/services/get-client-by-id.service.js';
import { GetClientHistoryService } from '@modules/clients/services/get-client-history.service.js';
import { GetClientTagsService } from '@modules/clients/services/get-client-tags.service.js';
import { GetClientsPaginatedService } from '@modules/clients/services/get-clients-paginated.service.js';
import { UpdateClientService } from '@modules/clients/services/update-client.service.js';
import { DashboardController } from '@modules/dashboard/controllers/dashboard.controller.js';
import { GetDashboardSummaryService } from '@modules/dashboard/services/get-dashboard-summary.service.js';
import { HeadquartersController } from '@modules/headquarters/controllers/headquarters.controller.js';
import type { CreateHeadquarterDto } from '@modules/headquarters/dtos/create-headquarter.dto.js';
import { CreateHeadquarterClosureService } from '@modules/headquarters/services/create-headquarter-closure.service.js';
import { CreateHeadquarterService } from '@modules/headquarters/services/create-headquarter.service.js';
import { DeleteHeadquarterClosureService } from '@modules/headquarters/services/delete-headquarter-closure.service.js';
import { DeleteHeadquarterService } from '@modules/headquarters/services/delete-headquarter.service.js';
import { GetHeadquarterByIdService } from '@modules/headquarters/services/get-headquarter-by-id.service.js';
import { GetHeadquarterClosuresService } from '@modules/headquarters/services/get-headquarter-closures.service.js';
import { GetHeadquartersService } from '@modules/headquarters/services/get-headquarters.service.js';
import { UpdateHeadquarterService } from '@modules/headquarters/services/update-headquarter.service.js';
import { ServicesController } from '@modules/services/controllers/services.controller.js';
import type { CreateServiceDto } from '@modules/services/dtos/create-service.dto.js';
import { CreateServiceCategoryService } from '@modules/services/services/create-service-category.service.js';
import { CreateServiceService } from '@modules/services/services/create-service.service.js';
import { DeleteServiceService } from '@modules/services/services/delete-service.service.js';
import { GetServiceByIdService } from '@modules/services/services/get-service-by-id.service.js';
import { GetServiceCategoriesService } from '@modules/services/services/get-service-categories.service.js';
import { GetServiceMetricsService } from '@modules/services/services/get-service-metrics.service.js';
import { GetServicesPaginatedService } from '@modules/services/services/get-services-paginated.service.js';
import { UpdateServiceService } from '@modules/services/services/update-service.service.js';

describe('Full Lifecycle E2E Smoke (integration)', () => {
  const TEST_JWT_SECRET = 'e2e-smoke-test-jwt-secret-key-1234567890';
  const ORG_ID = '10000000-0000-4000-8000-000000000001';
  const OWNER_ID = '20000000-0000-4000-8000-000000000001';
  const MAIN_HQ_ID = '30000000-0000-4000-8000-000000000001';
  const SECOND_HQ_ID = '30000000-0000-4000-8000-000000000002';
  const SERVICE_ID = '40000000-0000-4000-8000-000000000001';
  const CLIENT_ID = '50000000-0000-4000-8000-000000000001';
  const APPOINTMENT_ID = '60000000-0000-4000-8000-000000000001';
  const HISTORY_ID = '70000000-0000-4000-8000-000000000001';

  let app: INestApplication<App>;
  let jwtService: JwtService;

  beforeAll(async () => {
    const state = {
      headquartersCount: 0,
      servicePriceOverride: 0,
      clientsCount: 0,
      appointmentStatus: 'pending',
      appointmentTotal: 0,
      amountPaid: 0,
      paymentStatus: 'pending',
      historyRecords: [] as Array<{ id: string; idAppointment: string | null }>,
    };

    const allPermissionsRows = SYSTEM_PERMISSIONS.map((code) => ({ code }));

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
      ],
      controllers: [
        AuthController,
        HeadquartersController,
        ServicesController,
        ClientsController,
        AppointmentsController,
        DashboardController,
      ],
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
            query: vi.fn().mockResolvedValue(allPermissionsRows),
          },
        },
        // Auth services
        { provide: LoginService, useValue: { execute: vi.fn() } },
        LogoutService,
        {
          provide: RegisterOrganizationService,
          useValue: {
            execute: async (dto: RegisterOrganizationDto) => {
              state.headquartersCount = 1;
              const token = await jwtService.signAsync({
                sub: OWNER_ID,
                organizationId: ORG_ID,
                role: 'owner',
                email: dto.email,
              } satisfies JwtPayload);
              return {
                user: {
                  id: OWNER_ID,
                  idOrganization: ORG_ID,
                  idHeadquarters: [MAIN_HQ_ID],
                  name: dto.name,
                  lastName: dto.lastName,
                  email: dto.email,
                  phone: dto.phone,
                  jobPosition: 'Propietario',
                  imageUrl: null,
                  role: 'owner',
                  status: 'active',
                  emailVerified: false,
                  lastSignInAt: new Date().toISOString(),
                  permissions: [...SYSTEM_PERMISSIONS],
                  token,
                },
                organization: {
                  id: ORG_ID,
                  name: dto.organizationName,
                  slug: 'clinica-e2e',
                  legalName: null,
                  taxId: null,
                  email: dto.email,
                  phone: dto.phone,
                  logoUrl: null,
                  defaultCurrency: dto.defaultCurrency,
                  defaultTimezone: dto.defaultTimezone,
                  countryCode: dto.countryCode,
                  status: 'trial',
                },
                headquarter: {
                  id: MAIN_HQ_ID,
                  idOrganization: ORG_ID,
                  name: dto.headquarterName,
                  slug: 'sede-matriz',
                  isMain: true,
                  status: 'active',
                  timezone: dto.defaultTimezone,
                  street: dto.headquarterAddress,
                  city: dto.headquarterCity,
                  state: dto.headquarterState,
                  zipCode: dto.headquarterZipCode ?? '00000',
                  countryCode: dto.countryCode,
                },
              };
            },
          },
        },
        { provide: ForgotPasswordService, useValue: { execute: vi.fn() } },
        { provide: ResetPasswordService, useValue: { execute: vi.fn() } },
        { provide: VerifyEmailService, useValue: { execute: vi.fn() } },
        // Headquarters services
        { provide: GetHeadquartersService, useValue: { execute: vi.fn() } },
        { provide: GetHeadquarterByIdService, useValue: { execute: vi.fn() } },
        {
          provide: CreateHeadquarterService,
          useValue: {
            execute: (user: JwtPayload, dto: CreateHeadquarterDto) => {
              state.headquartersCount += 1;
              return Promise.resolve({
                id: SECOND_HQ_ID,
                idOrganization: user.organizationId,
                name: dto.name,
                slug: 'sucursal-norte',
                isMain: dto.isMain ?? false,
                status: 'active',
                timezone: dto.timezone ?? 'America/Mexico_City',
                email: null,
                phone: null,
                whatsapp: null,
                imageUrl: null,
                street: dto.street,
                extNumber: null,
                intNumber: null,
                neighborhood: null,
                city: dto.city,
                state: dto.state,
                zipCode: dto.zipCode,
                countryCode: dto.countryCode ?? 'MX',
                latitude: null,
                longitude: null,
                schedules: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            },
          },
        },
        { provide: UpdateHeadquarterService, useValue: { execute: vi.fn() } },
        { provide: DeleteHeadquarterService, useValue: { execute: vi.fn() } },
        {
          provide: GetHeadquarterClosuresService,
          useValue: { execute: vi.fn() },
        },
        {
          provide: CreateHeadquarterClosureService,
          useValue: { execute: vi.fn() },
        },
        {
          provide: DeleteHeadquarterClosureService,
          useValue: { execute: vi.fn() },
        },
        // Services module
        {
          provide: GetServiceCategoriesService,
          useValue: { execute: vi.fn() },
        },
        {
          provide: CreateServiceCategoryService,
          useValue: { execute: vi.fn() },
        },
        {
          provide: GetServicesPaginatedService,
          useValue: { execute: vi.fn() },
        },
        { provide: GetServiceMetricsService, useValue: { execute: vi.fn() } },
        { provide: GetServiceByIdService, useValue: { execute: vi.fn() } },
        {
          provide: CreateServiceService,
          useValue: {
            execute: (user: JwtPayload, dto: CreateServiceDto) => {
              const overridePrice =
                dto.priceOverrides?.[SECOND_HQ_ID] ?? dto.price;
              state.servicePriceOverride = overridePrice;
              return Promise.resolve({
                id: SERVICE_ID,
                idOrganization: user.organizationId,
                categoryId: null,
                categoryName: null,
                name: dto.name,
                description: dto.description ?? null,
                price: dto.price,
                discountPercent: dto.discountPercent ?? 0,
                finalPrice: dto.price,
                durationMinutes: dto.durationMinutes,
                imageUrl: null,
                isAvailable: true,
                idHeadquarters: dto.idHeadquarters ?? [],
                idStaff: dto.idStaff ?? [],
                priceOverrides: dto.priceOverrides ?? {},
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            },
          },
        },
        { provide: UpdateServiceService, useValue: { execute: vi.fn() } },
        { provide: DeleteServiceService, useValue: { execute: vi.fn() } },
        // Clients module
        { provide: GetClientTagsService, useValue: { execute: vi.fn() } },
        {
          provide: GetClientsPaginatedService,
          useValue: { execute: vi.fn() },
        },
        { provide: GetClientByIdService, useValue: { execute: vi.fn() } },
        {
          provide: CreateClientService,
          useValue: {
            execute: (user: JwtPayload, dto: CreateClientDto) => {
              state.clientsCount += 1;
              return Promise.resolve({
                id: CLIENT_ID,
                idOrganization: user.organizationId,
                idHeadquarter: dto.idHeadquarter ?? null,
                name: dto.name,
                lastName: dto.lastName,
                email: dto.email ?? null,
                phone: dto.phone,
                whatsapp: null,
                birthDate: dto.birthDate ?? null,
                notes: null,
                status: 'active',
                tags: dto.tags ?? [],
                completedCount: 0,
                noShowCount: 0,
                lastVisitAt: null,
                nextAppointmentAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            },
          },
        },
        { provide: UpdateClientService, useValue: { execute: vi.fn() } },
        { provide: DeleteClientService, useValue: { execute: vi.fn() } },
        { provide: GetClientHistoryService, useValue: { execute: vi.fn() } },
        {
          provide: CreateClientHistoryService,
          useValue: {
            execute: (
              user: JwtPayload,
              clientId: string,
              dto: CreateClientHistoryDto,
            ) => {
              state.historyRecords.push({
                id: HISTORY_ID,
                idAppointment: dto.idAppointment ?? null,
              });
              return Promise.resolve({
                id: HISTORY_ID,
                idOrganization: user.organizationId,
                idHeadquarter: dto.idHeadquarter,
                idClient: clientId,
                idStaff: user.sub,
                staffName: 'Ana García',
                idAppointment: dto.idAppointment ?? null,
                idService: dto.idService ?? null,
                title: dto.title,
                description: dto.description,
                notes: null,
                nextVisitRecommendation: null,
                performedAt: new Date().toISOString(),
                attachments: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            },
          },
        },
        {
          provide: DeleteClientHistoryService,
          useValue: { execute: vi.fn() },
        },
        // Appointments module
        { provide: GetAppointmentsService, useValue: { execute: vi.fn() } },
        {
          provide: GetAppointmentMetricsService,
          useValue: { execute: vi.fn() },
        },
        { provide: GetAppointmentByIdService, useValue: { execute: vi.fn() } },
        {
          provide: CreateAppointmentService,
          useValue: {
            execute: (user: JwtPayload, dto: CreateAppointmentDto) => {
              state.appointmentTotal = state.servicePriceOverride;
              state.appointmentStatus = 'pending';
              return Promise.resolve({
                id: APPOINTMENT_ID,
                idOrganization: user.organizationId,
                idHeadquarter: dto.idHeadquarter,
                headquarterName: 'Sucursal Norte',
                idClient: dto.idClient,
                clientName: 'Sofía Ramírez',
                clientPhone: '+525512345678',
                idStaff: dto.idStaff,
                staffName: 'Ana García',
                serviceName: 'Limpieza Dental',
                status: state.appointmentStatus,
                source: 'admin',
                startAt: dto.startAt,
                endAt: dto.endAt ?? null,
                currency: 'MXN',
                durationMinutes: 45,
                subtotal: state.appointmentTotal,
                discountPercent: 0,
                finalPrice: state.appointmentTotal,
                amountPaid: state.amountPaid,
                paymentStatus: state.paymentStatus,
                notes: null,
                cancellationReason: null,
                cancelledAt: null,
                rescheduledFromId: null,
                reminderSentAt: null,
                items: dto.items.map((item) => ({
                  id: 'item-1',
                  idService: item.idService,
                  serviceName: 'Limpieza Dental',
                  quantity: item.quantity ?? 1,
                  unitPrice: state.appointmentTotal,
                  unitDurationMinutes: 45,
                  discountPercent: 0,
                  lineDurationMinutes: 45,
                  lineTotal: state.appointmentTotal,
                })),
                payments: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            },
          },
        },
        { provide: UpdateAppointmentService, useValue: { execute: vi.fn() } },
        {
          provide: UpdateAppointmentStatusService,
          useValue: {
            execute: (
              user: JwtPayload,
              appointmentId: string,
              dto: UpdateAppointmentStatusDto,
            ) => {
              state.appointmentStatus = dto.status;
              return Promise.resolve({
                id: appointmentId,
                idOrganization: user.organizationId,
                idHeadquarter: SECOND_HQ_ID,
                headquarterName: 'Sucursal Norte',
                idClient: CLIENT_ID,
                clientName: 'Sofía Ramírez',
                clientPhone: '+525512345678',
                idStaff: OWNER_ID,
                staffName: 'Ana García',
                serviceName: 'Limpieza Dental',
                status: state.appointmentStatus,
                source: 'admin',
                startAt: '2026-05-10T16:00:00.000Z',
                endAt: '2026-05-10T16:45:00.000Z',
                currency: 'MXN',
                durationMinutes: 45,
                subtotal: state.appointmentTotal,
                discountPercent: 0,
                finalPrice: state.appointmentTotal,
                amountPaid: state.amountPaid,
                paymentStatus: state.paymentStatus,
                notes: null,
                cancellationReason: dto.cancellationReason ?? null,
                cancelledAt: null,
                rescheduledFromId: null,
                reminderSentAt: null,
                items: [],
                payments: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            },
          },
        },
        { provide: DeleteAppointmentService, useValue: { execute: vi.fn() } },
        {
          provide: RecordAppointmentPaymentService,
          useValue: {
            execute: (
              user: JwtPayload,
              appointmentId: string,
              dto: CreatePaymentDto,
            ) => {
              state.amountPaid += dto.amount;
              state.paymentStatus =
                state.amountPaid >= state.appointmentTotal ? 'paid' : 'partial';
              return Promise.resolve({
                id: appointmentId,
                idOrganization: user.organizationId,
                idHeadquarter: SECOND_HQ_ID,
                headquarterName: 'Sucursal Norte',
                idClient: CLIENT_ID,
                clientName: 'Sofía Ramírez',
                clientPhone: '+525512345678',
                idStaff: OWNER_ID,
                staffName: 'Ana García',
                serviceName: 'Limpieza Dental',
                status: state.appointmentStatus,
                source: 'admin',
                startAt: '2026-05-10T16:00:00.000Z',
                endAt: '2026-05-10T16:45:00.000Z',
                currency: 'MXN',
                durationMinutes: 45,
                subtotal: state.appointmentTotal,
                discountPercent: 0,
                finalPrice: state.appointmentTotal,
                amountPaid: state.amountPaid,
                paymentStatus: state.paymentStatus,
                notes: null,
                cancellationReason: null,
                cancelledAt: null,
                rescheduledFromId: null,
                reminderSentAt: null,
                items: [],
                payments: [
                  {
                    id: 'pay-1',
                    kind: dto.kind ?? 'payment',
                    method: dto.method,
                    amount: dto.amount,
                    currency: 'MXN',
                    reference: null,
                    notes: null,
                    paidAt: new Date().toISOString(),
                    receivedByStaffId: user.sub,
                    createdAt: new Date().toISOString(),
                  },
                ],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            },
          },
        },
        // Dashboard module
        {
          provide: GetDashboardSummaryService,
          useValue: {
            execute: () =>
              Promise.resolve({
                period: {
                  preset: 'month',
                  timezone: 'America/Mexico_City',
                  startDate: '2026-05-01',
                  endDate: '2026-05-31',
                  previousStartDate: '2026-04-01',
                  previousEndDate: '2026-04-30',
                },
                kpis: {
                  netRevenue: state.amountPaid,
                  previousNetRevenue: 0,
                  revenueChangePercent: state.amountPaid > 0 ? 100 : 0,
                  totalAppointments: 1,
                  completedAppointments:
                    state.appointmentStatus === 'completed' ? 1 : 0,
                  noShowAppointments: 0,
                  completionRate:
                    state.appointmentStatus === 'completed' ? 100 : 0,
                  noShowRate: 0,
                  newClients: state.clientsCount,
                  staffWorkingToday: 1,
                },
                incomeSummary: {
                  currency: 'MXN',
                  today: state.amountPaid,
                  week: state.amountPaid,
                  month: state.amountPaid,
                  year: state.amountPaid,
                },
                charts: {
                  appointmentsByDay: [],
                  revenueByDay: [],
                  topServices: [],
                  headquarterComparison: [],
                },
                upcomingAppointments: [],
              }),
          },
        },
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

  afterAll(async () => {
    await app.close();
  });

  it('executes the complete 9-step SaaS lifecycle from register to dashboard summary', async () => {
    // 1) POST /api/v1/auth/register
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Ana',
        lastName: 'García',
        email: 'owner.e2e@clinica.com',
        phone: '+525512345678',
        password: 'SecurePassword123!',
        organizationName: 'Clínica E2E',
        countryCode: 'MX',
        defaultCurrency: 'MXN',
        defaultTimezone: 'America/Mexico_City',
        headquarterName: 'Sede Matriz',
        headquarterAddress: 'Av. Reforma 100',
        headquarterCity: 'Ciudad de México',
        headquarterState: 'CDMX',
      })
      .expect(201);

    const token = registerRes.body.user.token as string;
    const ownerId = registerRes.body.user.id as string;
    expect(token).toBeTruthy();

    // 2) POST /api/v1/headquarters
    const hqRes = await request(app.getHttpServer())
      .post('/api/v1/headquarters')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Sucursal Norte',
        street: 'Av. Insurgentes 500',
        city: 'Ciudad de México',
        state: 'CDMX',
        zipCode: '06700',
      })
      .expect(201);

    const hqId = hqRes.body.id as string;
    expect(hqId).toBe(SECOND_HQ_ID);

    // 3) POST /api/v1/services
    const serviceRes = await request(app.getHttpServer())
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Limpieza Dental',
        price: 800,
        durationMinutes: 45,
        idHeadquarters: [hqId],
        priceOverrides: { [hqId]: 950 },
      })
      .expect(201);

    const serviceId = serviceRes.body.id as string;
    expect(serviceRes.body.priceOverrides[hqId]).toBe(950);

    // 4) POST /api/v1/clients
    const clientRes = await request(app.getHttpServer())
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Sofía',
        lastName: 'Ramírez',
        email: 'sofia@correo.com',
        phone: '+525598765432',
        idHeadquarter: hqId,
        tags: ['VIP'],
      })
      .expect(201);

    const clientId = clientRes.body.id as string;
    expect(clientRes.body.tags).toEqual(['VIP']);

    // 5) POST /api/v1/appointments
    const aptRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        idHeadquarter: hqId,
        idClient: clientId,
        idStaff: ownerId,
        startAt: '2026-05-10T16:00:00.000Z',
        endAt: '2026-05-10T16:45:00.000Z',
        items: [{ idService: serviceId, quantity: 1 }],
      })
      .expect(201);

    const aptId = aptRes.body.id as string;
    expect(aptRes.body.finalPrice).toBe(950);
    expect(aptRes.body.paymentStatus).toBe('pending');

    // 6) POST /api/v1/appointments/:id/payments
    const payRes = await request(app.getHttpServer())
      .post(`/api/v1/appointments/${aptId}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        method: 'card',
        amount: 950,
      })
      .expect(201);

    expect(payRes.body.amountPaid).toBe(950);
    expect(payRes.body.paymentStatus).toBe('paid');

    // 7) PATCH /api/v1/appointments/:id/status
    const statusRes = await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${aptId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'completed' })
      .expect(200);

    expect(statusRes.body.status).toBe('completed');

    // 8) POST /api/v1/clients/:id/history
    const historyRes = await request(app.getHttpServer())
      .post(`/api/v1/clients/${clientId}/history`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        idHeadquarter: hqId,
        idAppointment: aptId,
        idService: serviceId,
        title: 'Limpieza completada',
        description: 'Sin observaciones adversas',
      })
      .expect(201);

    expect(historyRes.body.idAppointment).toBe(aptId);

    // 9) GET /api/v1/dashboard/summary
    const dashboardRes = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?preset=month')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(dashboardRes.body.kpis.netRevenue).toBe(950);
    expect(dashboardRes.body.kpis.completedAppointments).toBe(1);
    expect(dashboardRes.body.kpis.newClients).toBe(1);
    expect(dashboardRes.body.incomeSummary.month).toBe(950);
  });
});
