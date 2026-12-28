import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { EnvConfig } from '@config/env.schema.js';
import type { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import type { AuthStaffRepository } from '@modules/auth/repositories/auth-staff.repository.js';
import { ResetPasswordService } from '@modules/auth/services/reset-password.service.js';

describe('ResetPasswordService (unit)', () => {
  const TEST_JWT_SECRET = 'super-secret-jwt-key-for-unit-tests-123456';

  let service: ResetPasswordService;
  let jwtService: JwtService;
  let authStaffRepository: {
    findActiveById: ReturnType<typeof vi.fn>;
    updatePasswordHash: ReturnType<typeof vi.fn>;
  };
  let configService: {
    get: ReturnType<typeof vi.fn>;
  };

  let originalPasswordHash: string;

  beforeAll(async () => {
    originalPasswordHash = await bcrypt.hash('OldPassword123!', 4);
  });

  beforeEach(() => {
    jwtService = new JwtService({});
    authStaffRepository = {
      findActiveById: vi.fn(),
      updatePasswordHash: vi.fn().mockResolvedValue(undefined),
    };
    configService = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'JWT_SECRET') {
          return TEST_JWT_SECRET;
        }
        return undefined;
      }),
    };

    service = new ResetPasswordService(
      authStaffRepository as unknown as AuthStaffRepository,
      jwtService,
      configService as unknown as ConfigService<EnvConfig, true>,
    );
  });

  it('updates passwordHash and returns message when reset token is valid', async () => {
    const staff = {
      id: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      passwordHash: originalPasswordHash,
      status: 'active',
    } as StaffEntity;

    const validToken = await jwtService.signAsync(
      { sub: staff.id, purpose: 'password_reset' },
      {
        secret: `${TEST_JWT_SECRET}${originalPasswordHash}`,
        expiresIn: '15m',
      },
    );

    authStaffRepository.findActiveById.mockResolvedValue(staff);

    const result = await service.execute({
      token: validToken,
      password: 'NewSecurePassword456!',
    });

    expect(result).toEqual({
      message: 'La contraseña se ha restablecido correctamente',
    });
    expect(authStaffRepository.updatePasswordHash).toHaveBeenCalledTimes(1);
    const [calledStaffId, calledOrgId, updatedHash] = authStaffRepository
      .updatePasswordHash.mock.calls[0] as [string, string, string];
    expect(calledStaffId).toBe('staff-uuid-1');
    expect(calledOrgId).toBe('org-uuid-1');
    expect(updatedHash).not.toBe(originalPasswordHash);
    await expect(
      bcrypt.compare('NewSecurePassword456!', updatedHash),
    ).resolves.toBe(true);
  });

  it('rejects a previously issued token after passwordHash has changed (single-use invalidation)', async () => {
    const tokenSignedWithOldHash = await jwtService.signAsync(
      { sub: 'staff-uuid-1', purpose: 'password_reset' },
      {
        secret: `${TEST_JWT_SECRET}${originalPasswordHash}`,
        expiresIn: '15m',
      },
    );

    const newPasswordHash = await bcrypt.hash('AlreadyChanged789!', 4);
    authStaffRepository.findActiveById.mockResolvedValue({
      id: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      passwordHash: newPasswordHash,
      status: 'active',
    } as StaffEntity);

    await expect(
      service.execute({
        token: tokenSignedWithOldHash,
        password: 'AnotherPassword999!',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(authStaffRepository.updatePasswordHash).not.toHaveBeenCalled();
  });

  it('throws BadRequestException for expired token or wrong purpose', async () => {
    const staff = {
      id: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      passwordHash: originalPasswordHash,
      status: 'active',
    } as StaffEntity;

    const expiredToken = await jwtService.signAsync(
      { sub: staff.id, purpose: 'password_reset' },
      {
        secret: `${TEST_JWT_SECRET}${originalPasswordHash}`,
        expiresIn: '-10s',
      },
    );

    authStaffRepository.findActiveById.mockResolvedValue(staff);

    await expect(
      service.execute({
        token: expiredToken,
        password: 'NewSecurePassword456!',
      }),
    ).rejects.toThrow(BadRequestException);

    const wrongPurposeToken = await jwtService.signAsync(
      { sub: staff.id, purpose: 'verify_email' },
      {
        secret: `${TEST_JWT_SECRET}${originalPasswordHash}`,
        expiresIn: '15m',
      },
    );

    await expect(
      service.execute({
        token: wrongPurposeToken,
        password: 'NewSecurePassword456!',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(authStaffRepository.updatePasswordHash).not.toHaveBeenCalled();
  });
});
