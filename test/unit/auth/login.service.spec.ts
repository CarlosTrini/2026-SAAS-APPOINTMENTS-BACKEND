import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import type { RoleEntity } from '@modules/staff/entities/role.entity.js';
import type { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import type { AuthStaffRepository } from '@modules/auth/repositories/auth-staff.repository.js';
import { LoginService } from '@modules/auth/services/login.service.js';

describe('LoginService (unit)', () => {
  let service: LoginService;
  let authStaffRepository: {
    findActiveByEmailWithRole: ReturnType<typeof vi.fn>;
    findActiveOrganizationById: ReturnType<typeof vi.fn>;
    updateLastSignIn: ReturnType<typeof vi.fn>;
    findActiveOrganizationHeadquarterIds: ReturnType<typeof vi.fn>;
    findAssignedHeadquarterIds: ReturnType<typeof vi.fn>;
    findEffectivePermissions: ReturnType<typeof vi.fn>;
  };
  let jwtService: {
    signAsync: ReturnType<typeof vi.fn>;
  };

  let validPasswordHash: string;

  const mockOrganization = {
    id: 'org-uuid-1',
    name: 'Clínica Sonrisa',
    slug: 'clinica-sonrisa',
    legalName: null,
    taxId: null,
    email: 'owner@clinica.com',
    phone: '+525512345678',
    logoUrl: null,
    defaultCurrency: 'MXN',
    defaultTimezone: 'America/Mexico_City',
    countryCode: 'MX',
    status: 'active',
  } as OrganizationEntity;

  const buildStaff = (
    overrides: Partial<StaffEntity> & { roleCode?: string } = {},
  ): StaffEntity => {
    const { roleCode = 'owner', ...rest } = overrides;
    return {
      id: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      roleId: 'role-uuid-1',
      role: { id: 'role-uuid-1', code: roleCode } as RoleEntity,
      firstName: 'Ana',
      lastName: 'García',
      email: 'owner@clinica.com',
      passwordHash: validPasswordHash,
      emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
      lastSignInAt: null,
      phone: '+525512345678',
      jobPosition: 'Propietario',
      imageUrl: null,
      status: 'active',
      countryCode: 'MX',
      ...rest,
    } as StaffEntity;
  };

  beforeAll(async () => {
    validPasswordHash = await bcrypt.hash('SecurePass123!', 4);
  });

  beforeEach(() => {
    authStaffRepository = {
      findActiveByEmailWithRole: vi.fn(),
      findActiveOrganizationById: vi.fn(),
      updateLastSignIn: vi.fn().mockResolvedValue(undefined),
      findActiveOrganizationHeadquarterIds: vi.fn(),
      findAssignedHeadquarterIds: vi.fn(),
      findEffectivePermissions: vi.fn(),
    };
    jwtService = {
      signAsync: vi.fn().mockResolvedValue('signed-jwt-token'),
    };

    service = new LoginService(
      authStaffRepository as unknown as AuthStaffRepository,
      jwtService as unknown as JwtService,
    );
  });

  it('authenticates an owner, resolves all active org headquarters, updates lastSignInAt, and never exposes passwordHash', async () => {
    const staff = buildStaff({ roleCode: 'owner' });
    authStaffRepository.findActiveByEmailWithRole.mockResolvedValue(staff);
    authStaffRepository.findActiveOrganizationById.mockResolvedValue(
      mockOrganization,
    );
    authStaffRepository.findActiveOrganizationHeadquarterIds.mockResolvedValue([
      'hq-1',
      'hq-2',
    ]);
    authStaffRepository.findEffectivePermissions.mockResolvedValue([
      'dashboard:read',
      'appointments:create',
    ]);

    const result = await service.execute({
      email: 'owner@clinica.com',
      password: 'SecurePass123!',
    });

    expect(authStaffRepository.updateLastSignIn).toHaveBeenCalledWith(
      'staff-uuid-1',
      'org-uuid-1',
      expect.any(Date),
    );
    expect(
      authStaffRepository.findActiveOrganizationHeadquarterIds,
    ).toHaveBeenCalledWith('org-uuid-1');
    expect(
      authStaffRepository.findAssignedHeadquarterIds,
    ).not.toHaveBeenCalled();
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'owner@clinica.com',
    });

    expect(result.user).toEqual({
      id: 'staff-uuid-1',
      idOrganization: 'org-uuid-1',
      idHeadquarters: ['hq-1', 'hq-2'],
      name: 'Ana',
      lastName: 'García',
      email: 'owner@clinica.com',
      phone: '+525512345678',
      jobPosition: 'Propietario',
      imageUrl: null,
      role: 'owner',
      status: 'active',
      emailVerified: true,
      lastSignInAt: expect.any(String),
      permissions: ['dashboard:read', 'appointments:create'],
      token: 'signed-jwt-token',
    });
    expect(result.organization).toEqual({
      id: 'org-uuid-1',
      name: 'Clínica Sonrisa',
      slug: 'clinica-sonrisa',
      legalName: null,
      taxId: null,
      email: 'owner@clinica.com',
      phone: '+525512345678',
      logoUrl: null,
      defaultCurrency: 'MXN',
      defaultTimezone: 'America/Mexico_City',
      countryCode: 'MX',
      status: 'active',
    });
    expect('passwordHash' in result.user).toBe(false);
    expect(JSON.stringify(result)).not.toContain(validPasswordHash);
  });

  it('resolves assigned staff_headquarters when role is employee', async () => {
    const staff = buildStaff({
      id: 'emp-uuid-1',
      email: 'emp@clinica.com',
      roleCode: 'employee',
    });
    authStaffRepository.findActiveByEmailWithRole.mockResolvedValue(staff);
    authStaffRepository.findActiveOrganizationById.mockResolvedValue(
      mockOrganization,
    );
    authStaffRepository.findAssignedHeadquarterIds.mockResolvedValue(['hq-1']);
    authStaffRepository.findEffectivePermissions.mockResolvedValue([
      'appointments:read',
    ]);

    const result = await service.execute({
      email: 'emp@clinica.com',
      password: 'SecurePass123!',
    });

    expect(
      authStaffRepository.findAssignedHeadquarterIds,
    ).toHaveBeenCalledWith('emp-uuid-1', 'org-uuid-1');
    expect(
      authStaffRepository.findActiveOrganizationHeadquarterIds,
    ).not.toHaveBeenCalled();
    expect(result.user.idHeadquarters).toEqual(['hq-1']);
    expect(result.user.role).toBe('employee');
  });

  it('throws UnauthorizedException when password is incorrect', async () => {
    const staff = buildStaff();
    authStaffRepository.findActiveByEmailWithRole.mockResolvedValue(staff);

    await expect(
      service.execute({
        email: 'owner@clinica.com',
        password: 'WrongPassword999!',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(authStaffRepository.updateLastSignIn).not.toHaveBeenCalled();
    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedException when staff is inactive or has no passwordHash', async () => {
    const inactiveStaff = buildStaff({ status: 'inactive' });
    authStaffRepository.findActiveByEmailWithRole.mockResolvedValueOnce(
      inactiveStaff,
    );

    await expect(
      service.execute({
        email: 'owner@clinica.com',
        password: 'SecurePass123!',
      }),
    ).rejects.toThrow(UnauthorizedException);

    const noPasswordStaff = buildStaff({ passwordHash: null });
    authStaffRepository.findActiveByEmailWithRole.mockResolvedValueOnce(
      noPasswordStaff,
    );

    await expect(
      service.execute({
        email: 'owner@clinica.com',
        password: 'SecurePass123!',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(authStaffRepository.updateLastSignIn).not.toHaveBeenCalled();
    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });
});
