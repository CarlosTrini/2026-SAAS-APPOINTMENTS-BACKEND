import { type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter.js';
import { HealthController } from '@modules/health/controllers/health.controller.js';
import { CheckHealthService } from '@modules/health/services/check-health.service.js';

describe('HealthController (integration)', () => {
  let app: INestApplication<App>;
  let queryMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryMock = vi.fn();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        CheckHealthService,
        {
          provide: DataSource,
          useValue: {
            query: queryMock,
          },
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns 200 with ok status when database responds', async () => {
    queryMock.mockResolvedValueOnce([{ '1': 1 }]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(queryMock).toHaveBeenCalledWith('SELECT 1');
    expect(response.body).toEqual({
      status: 'ok',
      database: 'up',
      timestamp: expect.any(String),
    });
    expect(Number.isNaN(Date.parse(response.body.timestamp as string))).toBe(
      false,
    );
  });

  it('GET /api/v1/health returns 503 with homogeneous error format when database fails', async () => {
    queryMock.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(503);

    expect(queryMock).toHaveBeenCalledWith('SELECT 1');
    expect(response.body).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Error de conexión con la base de datos',
      timestamp: expect.any(String),
      path: '/api/v1/health',
    });
    expect(Number.isNaN(Date.parse(response.body.timestamp as string))).toBe(
      false,
    );
  });
});
