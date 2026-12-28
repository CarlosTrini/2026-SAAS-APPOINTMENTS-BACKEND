import { BadRequestException, ConflictException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { EnvConfig } from '@config/env.schema.js';
import type { ProfileResponseDto } from '@modules/profile/dtos/profile-response.dto.js';
import type { UpdateProfileDto } from '@modules/profile/dtos/update-profile.dto.js';
import type {
  OwnProfilePatch,
  ProfileRepository,
} from '@modules/profile/repositories/profile.repository.js';
import type { GetMyProfileService } from '@modules/profile/services/get-my-profile.service.js';
import { RequestEmailVerificationService } from '@modules/profile/services/request-email-verification.service.js';
import {
  MAX_AVATAR_FILE_SIZE_BYTES,
  UpdateMyAvatarService,
} from '@modules/profile/services/update-my-avatar.service.js';
import { UpdateMyProfileService } from '@modules/profile/services/update-my-profile.service.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';

const RECEPTIONIST_USER: JwtPayload = {
  sub: 'staff-rec-1',
  organizationId: 'org-uuid-1',
  role: 'receptionist',
  email: 'rec@clinica.com',
};

const buildStaffEntity = (
  overrides: Partial<StaffEntity> = {},
): StaffEntity =>
  Object.assign(new StaffEntity(), {
    id: 'staff-rec-1',
    organizationId: 'org-uuid-1',
    roleId: 'role-rec-id',
    firstName: 'Laura',
    lastName: 'Pérez',
    email: 'rec@clinica.com',
    passwordHash: 'existing-hash',
    emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    lastSignInAt: null,
    phone: '+525512345678',
    jobPosition: 'Recepcionista',
    imageUrl: null,
    status: 'active',
    ...overrides,
  });

const buildProfileResponse = (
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
  emailVerified: true,
  lastSignInAt: null,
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

describe('Profile Services (unit)', () => {
  describe('UpdateMyProfileService', () => {
    let service: UpdateMyProfileService;
    let profileRepository: {
      findActiveProfileById: ReturnType<typeof vi.fn>;
      existsActiveEmailExcludingStaff: ReturnType<typeof vi.fn>;
      updateOwnProfileFields: ReturnType<typeof vi.fn>;
    };
    let getMyProfileService: {
      execute: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      profileRepository = {
        findActiveProfileById: vi.fn(),
        existsActiveEmailExcludingStaff: vi.fn(),
        updateOwnProfileFields: vi.fn().mockResolvedValue(undefined),
      };
      getMyProfileService = {
        execute: vi.fn().mockResolvedValue(buildProfileResponse()),
      };

      service = new UpdateMyProfileService(
        profileRepository as unknown as ProfileRepository,
        getMyProfileService as unknown as GetMyProfileService,
      );
    });

    it('blocks privilege escalation fields and only sends allowed personal fields to updateOwnProfileFields', async () => {
      profileRepository.findActiveProfileById.mockResolvedValue(
        buildStaffEntity(),
      );

      const maliciousPayload = {
        name: 'Ana',
        role: 'owner',
        permissions: ['staff:delete'],
        status: 'active',
        idHeadquarters: ['hq-9'],
        idOrganization: 'org-2',
        jobPosition: 'CEO',
        emailVerified: true,
      } as unknown as UpdateProfileDto;

      await service.execute(RECEPTIONIST_USER, maliciousPayload);

      expect(profileRepository.updateOwnProfileFields).toHaveBeenCalledTimes(1);
      const [orgId, staffId, patch] = profileRepository.updateOwnProfileFields
        .mock.calls[0] as [string, string, OwnProfilePatch];

      expect(orgId).toBe('org-uuid-1');
      expect(staffId).toBe('staff-rec-1');
      expect(patch).toEqual({ firstName: 'Ana' });
      expect('role' in patch).toBe(false);
      expect('permissions' in patch).toBe(false);
      expect('status' in patch).toBe(false);
      expect('idHeadquarters' in patch).toBe(false);
      expect('idOrganization' in patch).toBe(false);
      expect('jobPosition' in patch).toBe(false);
      expect('emailVerified' in patch).toBe(false);
    });

    it('validates email uniqueness (409) and resets emailVerifiedAt to null when email changes', async () => {
      profileRepository.findActiveProfileById.mockResolvedValue(
        buildStaffEntity({ email: 'rec@clinica.com' }),
      );

      // Duplicate email => 409 ConflictException
      profileRepository.existsActiveEmailExcludingStaff.mockResolvedValueOnce(
        true,
      );
      await expect(
        service.execute(RECEPTIONIST_USER, { email: 'taken@clinica.com' }),
      ).rejects.toThrow(ConflictException);
      expect(profileRepository.updateOwnProfileFields).not.toHaveBeenCalled();

      // Unique new email => updates email and sets emailVerifiedAt: null
      profileRepository.existsActiveEmailExcludingStaff.mockResolvedValueOnce(
        false,
      );
      getMyProfileService.execute.mockResolvedValueOnce(
        buildProfileResponse({
          email: 'new.rec@clinica.com',
          emailVerified: false,
        }),
      );

      const result = await service.execute(RECEPTIONIST_USER, {
        email: '  NEW.REC@clinica.com ',
      });

      expect(profileRepository.updateOwnProfileFields).toHaveBeenCalledWith(
        'org-uuid-1',
        'staff-rec-1',
        {
          email: 'new.rec@clinica.com',
          emailVerifiedAt: null,
        },
      );
      expect(result.emailVerified).toBe(false);
    });

    it('hashes password with bcrypt when provided and omits passwordHash when undefined or empty', async () => {
      profileRepository.findActiveProfileById.mockResolvedValue(
        buildStaffEntity(),
      );

      // Empty password => no passwordHash in patch
      await service.execute(RECEPTIONIST_USER, {
        name: 'Laura',
        password: '   ',
      });
      const patchWithoutPassword = profileRepository.updateOwnProfileFields.mock
        .calls[0][2] as OwnProfilePatch;
      expect(patchWithoutPassword).toEqual({ firstName: 'Laura' });
      expect('passwordHash' in patchWithoutPassword).toBe(false);

      // Valid password >= 8 chars => bcrypt passwordHash included
      await service.execute(RECEPTIONIST_USER, {
        password: 'NewPassword123!',
      });
      const patchWithPassword = profileRepository.updateOwnProfileFields.mock
        .calls[1][2] as OwnProfilePatch;
      expect(typeof patchWithPassword.passwordHash).toBe('string');
      await expect(
        bcrypt.compare('NewPassword123!', patchWithPassword.passwordHash ?? ''),
      ).resolves.toBe(true);
    });
  });

  describe('UpdateMyAvatarService', () => {
    let service: UpdateMyAvatarService;
    let profileRepository: {
      findActiveProfileById: ReturnType<typeof vi.fn>;
      updateAvatarUrl: ReturnType<typeof vi.fn>;
    };
    let getMyProfileService: {
      execute: ReturnType<typeof vi.fn>;
    };
    let configService: {
      get: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      profileRepository = {
        findActiveProfileById: vi.fn().mockResolvedValue(buildStaffEntity()),
        updateAvatarUrl: vi.fn().mockResolvedValue(undefined),
      };
      getMyProfileService = {
        execute: vi
          .fn()
          .mockResolvedValue(
            buildProfileResponse({ imageUrl: 'https://cdn.clinica.com/a.png' }),
          ),
      };
      configService = {
        get: vi.fn().mockReturnValue('test'),
      };

      service = new UpdateMyAvatarService(
        profileRepository as unknown as ProfileRepository,
        getMyProfileService as unknown as GetMyProfileService,
        configService as unknown as ConfigService<EnvConfig, true>,
      );
    });

    it('rejects unsupported MIME type (image/svg+xml) and files > 2 MB with BadRequestException (400)', async () => {
      await expect(
        service.execute(RECEPTIONIST_USER, {
          mimetype: 'image/svg+xml',
          size: 1024,
          originalname: 'avatar.svg',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.execute(RECEPTIONIST_USER, {
          mimetype: 'image/png',
          size: MAX_AVATAR_FILE_SIZE_BYTES + 1,
          originalname: 'large.png',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(profileRepository.updateAvatarUrl).not.toHaveBeenCalled();
    });

    it('accepts valid imageUrl and updates staff.image_url', async () => {
      const result = await service.execute(RECEPTIONIST_USER, undefined, {
        imageUrl: '  https://cdn.clinica.com/a.png  ',
      });

      expect(profileRepository.updateAvatarUrl).toHaveBeenCalledWith(
        'org-uuid-1',
        'staff-rec-1',
        'https://cdn.clinica.com/a.png',
      );
      expect(result.imageUrl).toBe('https://cdn.clinica.com/a.png');
    });

    it('throws BadRequestException (400) when neither file nor imageUrl is provided', async () => {
      await expect(
        service.execute(RECEPTIONIST_USER, undefined, {}),
      ).rejects.toThrow(BadRequestException);
      expect(profileRepository.updateAvatarUrl).not.toHaveBeenCalled();
    });
  });

  describe('RequestEmailVerificationService', () => {
    let service: RequestEmailVerificationService;
    let profileRepository: {
      findActiveProfileById: ReturnType<typeof vi.fn>;
    };
    let jwtService: {
      signAsync: ReturnType<typeof vi.fn>;
    };
    let configService: {
      get: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      profileRepository = {
        findActiveProfileById: vi.fn(),
      };
      jwtService = {
        signAsync: vi.fn().mockResolvedValue('verify-email-jwt'),
      };
      configService = {
        get: vi.fn((key: keyof EnvConfig) => {
          if (key === 'JWT_SECRET') return 'test-secret';
          if (key === 'JWT_ACTION_EXPIRES_IN') return '30m';
          if (key === 'NODE_ENV') return 'test';
          return undefined;
        }),
      };

      service = new RequestEmailVerificationService(
        profileRepository as unknown as ProfileRepository,
        jwtService as unknown as JwtService,
        configService as unknown as ConfigService<EnvConfig, true>,
      );
    });

    it('signs JWT with purpose verify_email when emailVerifiedAt is null, and skips signing when already verified', async () => {
      // Unverified => signs JWT
      profileRepository.findActiveProfileById.mockResolvedValueOnce(
        buildStaffEntity({ emailVerifiedAt: null }),
      );
      const resUnverified = await service.execute(RECEPTIONIST_USER);
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        { sub: 'staff-rec-1', purpose: 'verify_email' },
        { secret: 'test-secret', expiresIn: '30m' },
      );
      expect(resUnverified.message).toBe(
        'Se han enviado las instrucciones para verificar tu correo',
      );

      // Already verified => does NOT sign JWT
      jwtService.signAsync.mockClear();
      profileRepository.findActiveProfileById.mockResolvedValueOnce(
        buildStaffEntity({ emailVerifiedAt: new Date('2026-01-01T00:00:00Z') }),
      );
      const resVerified = await service.execute(RECEPTIONIST_USER);
      expect(jwtService.signAsync).not.toHaveBeenCalled();
      expect(resVerified.message).toBe(
        'El correo electrónico ya está verificado',
      );
    });
  });
});
