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
import { DashboardController } from '@modules/dashboard/controllers/dashboard.controller.js';
import { GetDashboardSummaryService } from '@modules/dashboard/services/get-dashboard-summary.service.js';

describe('DashboardController (integration)', () => {
  const TEST_JWT_SECRET = 'dash-integration-test-jwt-secret-1234567890';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let dataSourceQueryMock: ReturnType<typeof vi.fn>;
  let getSummaryMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-owner-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  beforeEach(async () => {
    dataSourceQueryMock = vi.fn();
    getSummaryMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [DashboardController],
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
        { provide: GetDashboardSummaryService, useValue: getSummaryMock },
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

  it('GET /api/v1/dashboard/summary returns 401 without JWT', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary')
      .expect(401);
  });

  it('GET /api/v1/dashboard/summary returns 403 when staff lacks dashboard:read', async () => {
    const token = await signToken({ role: 'employee' });
    dataSourceQueryMock.mockResolvedValueOnce([{ code: 'appointments:read' }]);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('GET /api/v1/dashboard/summary returns 400 with invalid preset', async () => {
    const token = await signToken();
    dataSourceQueryMock.mockResolvedValueOnce([{ code: 'dashboard:read' }]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?preset=decade')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);

    expect(response.body.statusCode).toBe(400);
    expect(getSummaryMock.execute).not.toHaveBeenCalled();
  });

  it('GET /api/v1/dashboard/summary returns 200 with full camelCase payload when authorized', async () => {
    const token = await signToken();
    dataSourceQueryMock.mockResolvedValueOnce([{ code: 'dashboard:read' }]);

    const summaryPayload = {
      period: {
        preset: 'month',
        timezone: 'America/Mexico_City',
        startDate: '2026-04-01',
        endDate: '2026-04-30',
        previousStartDate: '2026-03-02',
        previousEndDate: '2026-03-31',
      },
      kpis: {
        netRevenue: 15000,
        previousNetRevenue: 10000,
        revenueChangePercent: 50,
        totalAppointments: 20,
        completedAppointments: 16,
        noShowAppointments: 2,
        completionRate: 80,
        noShowRate: 10,
        newClients: 9,
        staffWorkingToday: 3,
      },
      incomeSummary: {
        currency: 'MXN',
        today: 1200,
        week: 5400,
        month: 15000,
        year: 85000,
      },
      charts: {
        appointmentsByDay: [],
        revenueByDay: [],
        topServices: [],
        headquarterComparison: [],
      },
      upcomingAppointments: [],
    };
    getSummaryMock.execute.mockResolvedValueOnce(summaryPayload);

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?preset=month')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toEqual(summaryPayload);
    expect(getSummaryMock.execute).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-uuid-1' }),
      expect.objectContaining({ preset: 'month' }),
    );
  });
});
