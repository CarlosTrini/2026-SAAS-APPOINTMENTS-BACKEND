import { ConflictException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { DataSource, EntityManager } from 'typeorm';
import { HeadquarterBusinessHourEntity } from '@modules/headquarters/entities/headquarter-business-hour.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffWorkingHourEntity } from '@modules/staff/entities/staff-working-hour.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import type { RegisterOrganizationDto } from '@modules/auth/dtos/register-organization.dto.js';
import type { AuthStaffRepository } from '@modules/auth/repositories/auth-staff.repository.js';
import { RegisterOrganizationService } from '@modules/auth/services/register-organization.service.js';

describe('RegisterOrganizationService (unit)', () => {
  let service: RegisterOrganizationService;
  let dataSource: { transaction: ReturnType<typeof vi.fn> };
  let authStaffRepository: {
    existsActiveByEmail: ReturnType<typeof vi.fn>;
    findSystemRoleByCode: ReturnType<typeof vi.fn>;
    existsOrganizationBySlug: ReturnType<typeof vi.fn>;
    findEffectivePermissions: ReturnType<typeof vi.fn>;
  };
  let jwtService: { signAsync: ReturnType<typeof vi.fn> };

  const baseDto: RegisterOrganizationDto = {
    name: 'Ana',
    lastName: 'García',
    email: 'ana.garcia@clinica.com',
    phone: '+525512345678',
    password: 'SecurePass123!',
    organizationName: 'Clínica Dental Sonrisa',
    countryCode: 'MX',
    defaultCurrency: 'MXN',
    defaultTimezone: 'America/Mexico_City',
    headquarterName: 'Sede Matriz Polanco',
    headquarterAddress: 'Av. Presidente Masaryk 123',
    headquarterCity: 'Ciudad de México',
    headquarterState: 'CDMX',
    headquarterZipCode: '11560',
  };

  beforeEach(() => {
    authStaffRepository = {
      existsActiveByEmail: vi.fn(),
      findSystemRoleByCode: vi.fn(),
      existsOrganizationBySlug: vi.fn(),
      findEffectivePermissions: vi.fn(),
    };
    jwtService = {
      signAsync: vi.fn().mockResolvedValue('registered-jwt-token'),
    };
    dataSource = {
      transaction: vi.fn(),
    };

    service = new RegisterOrganizationService(
      dataSource as unknown as DataSource,
      authStaffRepository as unknown as AuthStaffRepository,
      jwtService as unknown as JwtService,
    );
  });

  it('creates organization, main headquarter, L-S business hours, owner staff, staff_headquarters, and staff_working_hours in one transaction', async () => {
    const orgRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({
        legalName: null,
        taxId: null,
        logoUrl: null,
        ...data,
      })),
      save: vi.fn((entity: Record<string, unknown>) =>
        Promise.resolve({ id: 'org-uuid-1', ...entity }),
      ),
    };
    const hqRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entity: Record<string, unknown>) =>
        Promise.resolve({ id: 'hq-uuid-1', ...entity }),
      ),
    };
    const hqHoursRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
    };
    const staffRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({
        imageUrl: null,
        ...data,
      })),
      save: vi.fn((entity: Record<string, unknown>) =>
        Promise.resolve({ id: 'staff-uuid-1', ...entity }),
      ),
    };
    const staffHqRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entity: Record<string, unknown>) => Promise.resolve(entity)),
    };
    const staffHoursRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
    };

    const repoMap = new Map<unknown, unknown>([
      [OrganizationEntity, orgRepo],
      [HeadquarterEntity, hqRepo],
      [HeadquarterBusinessHourEntity, hqHoursRepo],
      [StaffEntity, staffRepo],
      [StaffHeadquarterEntity, staffHqRepo],
      [StaffWorkingHourEntity, staffHoursRepo],
    ]);

    const mockManager = {
      getRepository: vi.fn((entity: unknown) => repoMap.get(entity)),
    } as unknown as EntityManager;

    dataSource.transaction.mockImplementation(
      (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(mockManager),
    );

    authStaffRepository.existsActiveByEmail.mockResolvedValue(false);
    authStaffRepository.findSystemRoleByCode.mockResolvedValue({
      id: 'role-owner-id',
      code: 'owner',
    });
    authStaffRepository.existsOrganizationBySlug.mockResolvedValue(false);
    authStaffRepository.findEffectivePermissions.mockResolvedValue([
      'dashboard:read',
      'appointments:read',
      'appointments:create',
    ]);

    const result = await service.execute(baseDto);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);

    // Organization created with trial status and fallback email/phone from owner
    expect(orgRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Clínica Dental Sonrisa',
        slug: 'clinica-dental-sonrisa',
        email: 'ana.garcia@clinica.com',
        phone: '+525512345678',
        status: 'trial',
        countryCode: 'MX',
        defaultCurrency: 'MXN',
      }),
    );

    // Main headquarter created with fallback email/phone from owner
    expect(hqRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-uuid-1',
        name: 'Sede Matriz Polanco',
        email: 'ana.garcia@clinica.com',
        phone: '+525512345678',
        isMain: true,
        status: 'active',
      }),
    );

    // Headquarter business hours: Mon-Sat (1..6) with break 14:00-15:00 => 12 rows, no Sunday (7)
    const savedHqHours = hqHoursRepo.save.mock.calls[0][0] as Array<{
      organizationId: string;
      headquarterId: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    }>;
    expect(savedHqHours).toHaveLength(12);
    expect(savedHqHours.some((row) => row.dayOfWeek === 7)).toBe(false);
    expect(savedHqHours.slice(0, 2)).toEqual([
      {
        organizationId: 'org-uuid-1',
        headquarterId: 'hq-uuid-1',
        dayOfWeek: 1,
        startTime: '09:00:00',
        endTime: '14:00:00',
      },
      {
        organizationId: 'org-uuid-1',
        headquarterId: 'hq-uuid-1',
        dayOfWeek: 1,
        startTime: '15:00:00',
        endTime: '18:00:00',
      },
    ]);

    // Staff owner created with hashed password
    const staffCreateArg = staffRepo.create.mock.calls[0][0] as {
      roleId: string;
      passwordHash: string;
      organizationId: string;
      status: string;
    };
    expect(staffCreateArg.roleId).toBe('role-owner-id');
    expect(staffCreateArg.organizationId).toBe('org-uuid-1');
    expect(staffCreateArg.status).toBe('active');
    expect(staffCreateArg.passwordHash).not.toBe(baseDto.password);
    await expect(
      bcrypt.compare(baseDto.password, staffCreateArg.passwordHash),
    ).resolves.toBe(true);

    // Staff headquarter link created
    expect(staffHqRepo.save).toHaveBeenCalledWith({
      organizationId: 'org-uuid-1',
      staffId: 'staff-uuid-1',
      headquarterId: 'hq-uuid-1',
    });

    // Staff working hours: 12 rows matching Mon-Sat with break 14:00-15:00
    const savedStaffHours = staffHoursRepo.save.mock.calls[0][0] as unknown[];
    expect(savedStaffHours).toHaveLength(12);

    // JWT signed and response contract verified without passwordHash
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'staff-uuid-1',
      organizationId: 'org-uuid-1',
      role: 'owner',
      email: 'ana.garcia@clinica.com',
    });
    expect(result.user).toEqual(
      expect.objectContaining({
        id: 'staff-uuid-1',
        idOrganization: 'org-uuid-1',
        idHeadquarters: ['hq-uuid-1'],
        role: 'owner',
        email: 'ana.garcia@clinica.com',
        token: 'registered-jwt-token',
      }),
    );
    expect('passwordHash' in result.user).toBe(false);
    expect(result.organization.status).toBe('trial');
    expect(result.headquarter.isMain).toBe(true);
  });

  it('uses distinct organizationEmail/Phone and headquarterEmail/Phone while keeping owner email/phone on staff', async () => {
    const orgRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({
        legalName: null,
        taxId: null,
        logoUrl: null,
        ...data,
      })),
      save: vi.fn((entity: Record<string, unknown>) =>
        Promise.resolve({ id: 'org-uuid-2', ...entity }),
      ),
    };
    const hqRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entity: Record<string, unknown>) =>
        Promise.resolve({ id: 'hq-uuid-2', ...entity }),
      ),
    };
    const hqHoursRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
    };
    const staffRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({
        imageUrl: null,
        ...data,
      })),
      save: vi.fn((entity: Record<string, unknown>) =>
        Promise.resolve({ id: 'staff-uuid-2', ...entity }),
      ),
    };
    const staffHqRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entity: Record<string, unknown>) => Promise.resolve(entity)),
    };
    const staffHoursRepo = {
      create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
      save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
    };

    const repoMap = new Map<unknown, unknown>([
      [OrganizationEntity, orgRepo],
      [HeadquarterEntity, hqRepo],
      [HeadquarterBusinessHourEntity, hqHoursRepo],
      [StaffEntity, staffRepo],
      [StaffHeadquarterEntity, staffHqRepo],
      [StaffWorkingHourEntity, staffHoursRepo],
    ]);

    const mockManager = {
      getRepository: vi.fn((entity: unknown) => repoMap.get(entity)),
    } as unknown as EntityManager;

    dataSource.transaction.mockImplementation(
      (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(mockManager),
    );

    authStaffRepository.existsActiveByEmail.mockResolvedValue(false);
    authStaffRepository.findSystemRoleByCode.mockResolvedValue({
      id: 'role-owner-id',
      code: 'owner',
    });
    authStaffRepository.existsOrganizationBySlug.mockResolvedValue(false);
    authStaffRepository.findEffectivePermissions.mockResolvedValue([
      'organization:read',
      'organization:update',
    ]);

    const dtoWithDistinctContacts: RegisterOrganizationDto = Object.assign(
      {},
      baseDto,
      {
        organizationEmail: 'contacto@clinica.com',
        organizationPhone: '+525500001111',
        headquarterEmail: 'polanco@clinica.com',
        headquarterPhone: '+525500002222',
      },
    );

    const result = await service.execute(dtoWithDistinctContacts);

    expect(orgRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'contacto@clinica.com',
        phone: '+525500001111',
      }),
    );
    expect(hqRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'polanco@clinica.com',
        phone: '+525500002222',
      }),
    );
    expect(staffRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'ana.garcia@clinica.com',
        phone: '+525512345678',
      }),
    );
    expect(result.organization.email).toBe('contacto@clinica.com');
    expect(result.organization.phone).toBe('+525500001111');
    expect(result.user.email).toBe('ana.garcia@clinica.com');
    expect(result.user.phone).toBe('+525512345678');
  });

  it('throws ConflictException (409) when email is already registered', async () => {
    const getRepositoryMock = vi.fn();
    const mockManager = {
      getRepository: getRepositoryMock,
    } as unknown as EntityManager;

    dataSource.transaction.mockImplementation(
      (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(mockManager),
    );
    authStaffRepository.existsActiveByEmail.mockResolvedValue(true);

    await expect(service.execute(baseDto)).rejects.toThrow(ConflictException);
    expect(getRepositoryMock).not.toHaveBeenCalled();
    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });
});
