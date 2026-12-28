import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { JwtStrategy } from '@modules/auth/strategies/jwt.strategy.js';
import { ProfileController } from '@modules/profile/controllers/profile.controller.js';
import type { ProfileResponseDto } from '@modules/profile/dtos/profile-response.dto.js';
import { GetMyProfileService } from '@modules/profile/services/get-my-profile.service.js';
import { RequestEmailVerificationService } from '@modules/profile/services/request-email-verification.service.js';
import { UpdateMyAvatarService } from '@modules/profile/services/update-my-avatar.service.js';
import { UpdateMyProfileService } from '@modules/profile/services/update-my-profile.service.js';

describe('ProfileController (integration)', () => {
  const TEST_JWT_SECRET = 'profile-integration-test-jwt-secret-1234567890';

  let app: INestApplication<App>;
  let jwtService: JwtService;
  let getMyProfileMock: { execute: ReturnType<typeof vi.fn> };
  let updateMyProfileMock: { execute: ReturnType<typeof vi.fn> };
  let requestVerificationMock: { execute: ReturnType<typeof vi.fn> };
  let updateAvatarMock: { execute: ReturnType<typeof vi.fn> };

  const signToken = (overrides: Partial<JwtPayload> = {}) =>
    jwtService.signAsync({
      sub: 'staff-rec-1',
      organizationId: 'org-uuid-1',
      role: 'receptionist',
      email: 'rec@clinica.com',
      ...overrides,
    } satisfies JwtPayload);

  const buildSampleProfile = (
    overrides: Partial<ProfileResponseDto> = {},
  ): ProfileResponseDto => ({
    id: 'staff-rec-1',
    idOrganization: 'org-uuid-1',
    organizationName: 'Clínica Sonrisa',
    name: 'Laura',
    lastName: 'Pérez',
    email: 'rec@clinica.com',
    phone: '+525512345678',
    role: 'receptionist',
    status: 'active',
    effectiveStatus: 'active',
    currentTimeOff: null,
    jobPosition: 'Recepcionista',
    imageUrl: null,
    emailVerified: false,
    lastSignInAt: '2026-04-20T10:00:00.000Z',
    idHeadquarters: ['hq-uuid-1'],
    headquartersNames: ['Sede Matriz'],
    permissions: ['appointments:read'],
    emergencyContactName: null,
    emergencyContactPhone: null,
    street: null,
    city: null,
    state: null,
    zipCode: null,
    countryCode: 'MX',
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-01T10:00:00.000Z',
    ...overrides,
  });

  beforeEach(async () => {
    getMyProfileMock = { execute: vi.fn() };
    updateMyProfileMock = { execute: vi.fn() };
    requestVerificationMock = { execute: vi.fn() };
    updateAvatarMock = { execute: vi.fn() };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [ProfileController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'JWT_SECRET' ? TEST_JWT_SECRET : undefined,
          },
        },
        { provide: GetMyProfileService, useValue: getMyProfileMock },
        { provide: UpdateMyProfileService, useValue: updateMyProfileMock },
        {
          provide: RequestEmailVerificationService,
          useValue: requestVerificationMock,
        },
        { provide: UpdateMyAvatarService, useValue: updateAvatarMock },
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

  describe('GET /api/v1/profile/me', () => {
    it('returns 401 without JWT', async () => {
      await request(app.getHttpServer()).get('/api/v1/profile/me').expect(401);
    });

    it('returns 200 in camelCase without passwordHash for any authenticated role (e.g. receptionist without staff:read)', async () => {
      const token = await signToken({ role: 'receptionist' });
      const sampleProfile = buildSampleProfile();
      getMyProfileMock.execute.mockResolvedValueOnce(sampleProfile);

      const response = await request(app.getHttpServer())
        .get('/api/v1/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual(sampleProfile);
      expect('passwordHash' in response.body).toBe(false);
      expect(getMyProfileMock.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: 'staff-rec-1',
          organizationId: 'org-uuid-1',
          role: 'receptionist',
        }),
      );
    });
  });

  describe('PATCH /api/v1/profile/me', () => {
    it('returns 400 when attempting to send protected fields like role or permissions', async () => {
      const token = await signToken();

      const response = await request(app.getHttpServer())
        .patch('/api/v1/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Laura',
          role: 'owner',
          permissions: ['staff:delete'],
        })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(Array.isArray(response.body.message)).toBe(true);
      expect(updateMyProfileMock.execute).not.toHaveBeenCalled();
    });

    it('returns 200 with valid editable own profile fields', async () => {
      const token = await signToken();
      const updated = buildSampleProfile({ name: 'Laura María' });
      updateMyProfileMock.execute.mockResolvedValueOnce(updated);

      const response = await request(app.getHttpServer())
        .patch('/api/v1/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: '  Laura María  ',
          phone: '+525500001111',
        })
        .expect(200);

      expect(response.body).toEqual(updated);
      expect(updateMyProfileMock.execute).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'staff-rec-1' }),
        {
          name: 'Laura María',
          phone: '+525500001111',
        },
      );
    });
  });

  describe('POST /api/v1/profile/me/verify-email & /avatar', () => {
    it('POST /api/v1/profile/me/verify-email returns 200', async () => {
      const token = await signToken();
      requestVerificationMock.execute.mockResolvedValueOnce({
        message: 'Verification email instructions have been sent',
      });

      const response = await request(app.getHttpServer())
        .post('/api/v1/profile/me/verify-email')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({
        message: 'Verification email instructions have been sent',
      });
    });

    it('POST /api/v1/profile/me/avatar with imageUrl returns 200', async () => {
      const token = await signToken();
      const updated = buildSampleProfile({
        imageUrl: 'https://cdn.clinica.com/avatar.webp',
      });
      updateAvatarMock.execute.mockResolvedValueOnce(updated);

      const response = await request(app.getHttpServer())
        .post('/api/v1/profile/me/avatar')
        .set('Authorization', `Bearer ${token}`)
        .send({ imageUrl: 'https://cdn.clinica.com/avatar.webp' })
        .expect(200);

      expect(response.body).toEqual(updated);
      expect(updateAvatarMock.execute).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'staff-rec-1' }),
        undefined,
        { imageUrl: 'https://cdn.clinica.com/avatar.webp' },
      );
    });
  });
});
