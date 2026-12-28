import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { DataSource, EntityManager } from 'typeorm';
import type { SystemPermission } from '@common/constants/permissions.constant.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { RoleEntity } from '@modules/staff/entities/role.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffPermissionEntity } from '@modules/staff/entities/staff-permission.entity.js';
import type { StaffTimeOffEntity } from '@modules/staff/entities/staff-time-off.entity.js';
import { StaffWorkingHourEntity } from '@modules/staff/entities/staff-working-hour.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import type { StaffTimeOffRepository } from '@modules/staff/repositories/staff-time-off.repository.js';
import type { StaffRepository } from '@modules/staff/repositories/staff.repository.js';
import { CreateStaffTimeOffService } from '@modules/staff/services/create-staff-time-off.service.js';
import { CreateStaffService } from '@modules/staff/services/create-staff.service.js';
import { DeleteStaffService } from '@modules/staff/services/delete-staff.service.js';
import { UpdateStaffService } from '@modules/staff/services/update-staff.service.js';
import { computePermissionOverrides } from '@modules/staff/utils/staff-permissions-diff.util.js';

const OWNER_USER: JwtPayload = {
  sub: 'staff-owner-1',
  organizationId: 'org-uuid-1',
  role: 'owner',
  email: 'owner@clinica.com',
};

const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
const HQ_UUID_2 = '22222222-2222-4222-8222-222222222222';

const buildStaffEntity = (
  overrides: Partial<StaffEntity> = {},
): StaffEntity =>
  Object.assign(new StaffEntity(), {
    id: 'staff-uuid-2',
    organizationId: 'org-uuid-1',
    roleId: 'role-emp-id',
    role: { id: 'role-emp-id', code: 'employee' } as RoleEntity,
    firstName: 'Carlos',
    lastName: 'Mendoza',
    email: 'carlos@clinica.com',
    passwordHash: 'existing-bcrypt-hash',
    emailVerifiedAt: null,
    lastSignInAt: null,
    phone: '+525512345678',
    jobPosition: 'Especialista',
    imageUrl: null,
    status: 'active',
    emergencyContactName: null,
    emergencyContactPhone: null,
    street: null,
    city: null,
    state: null,
    zipCode: null,
    countryCode: 'MX',
    hiredAt: null,
    terminatedAt: null,
    createdAt: new Date('2026-04-01T10:00:00.000Z'),
    updatedAt: new Date('2026-04-01T10:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  });

describe('Staff Services & Permissions Diff (unit)', () => {
  describe('computePermissionOverrides', () => {
    it('computes grant for extra desired permissions and revoke for missing role permissions', () => {
      const rolePermissions: SystemPermission[] = [
        'appointments:read',
        'appointments:create',
        'clients:read',
      ];
      const desiredPermissions: SystemPermission[] = [
        'appointments:read',
        'clients:read',
        'services:read',
      ];

      const overrides = computePermissionOverrides(
        rolePermissions,
        desiredPermissions,
      );

      expect(overrides).toEqual([
        { permission: 'appointments:create', isGranted: false },
        { permission: 'services:read', isGranted: true },
      ]);
    });

    it('returns empty overrides when desired matches role permissions exactly', () => {
      const perms: SystemPermission[] = ['appointments:read', 'clients:read'];
      expect(computePermissionOverrides(perms, perms)).toEqual([]);
    });
  });

  describe('CreateStaffService', () => {
    it('creates staff, staff_headquarters, staff_working_hours, and staff_permissions overrides in transaction, omitting passwordHash when password is not provided', async () => {
      const staffRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) =>
          Promise.resolve(
            Object.assign(buildStaffEntity(), entity, {
              id: 'staff-new-1',
              createdAt: new Date('2026-04-20T10:00:00.000Z'),
              updatedAt: new Date('2026-04-20T10:00:00.000Z'),
            }),
          ),
        ),
      };
      const staffHqRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };
      const hoursRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };
      const staffPermRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };

      const repoMap = new Map<unknown, unknown>([
        [StaffEntity, staffRepo],
        [StaffHeadquarterEntity, staffHqRepo],
        [StaffWorkingHourEntity, hoursRepo],
        [StaffPermissionEntity, staffPermRepo],
      ]);

      const mockManager = {
        getRepository: vi.fn((entity: unknown) => repoMap.get(entity)),
      } as unknown as EntityManager;

      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };

      const staffRepository = {
        findValidHeadquarterIdsInOrganization: vi
          .fn()
          .mockResolvedValue([HQ_UUID_1]),
        existsActiveByEmail: vi.fn().mockResolvedValue(false),
        findSystemRoleByCode: vi.fn().mockResolvedValue({
          id: 'role-emp-id',
          code: 'employee',
        }),
        findRolePermissionCodes: vi
          .fn()
          .mockResolvedValue(['appointments:read', 'appointments:create']),
        findPermissionCatalogMap: vi.fn().mockResolvedValue(
          new Map<SystemPermission, number>([
            ['appointments:read', 1],
            ['appointments:create', 2],
            ['clients:create', 3],
          ]),
        ),
      };

      const service = new CreateStaffService(
        dataSource as unknown as DataSource,
        staffRepository as unknown as StaffRepository,
      );

      const result = await service.execute(OWNER_USER, {
        name: 'Carlos',
        lastName: 'Mendoza',
        email: 'carlos@clinica.com',
        role: 'employee',
        idHeadquarters: [HQ_UUID_1],
        permissions: ['appointments:read', 'clients:create'],
        schedules: [
          {
            dayOfWeek: 'monday',
            isActive: true,
            startTime: '09:00',
            endTime: '18:00',
            breakStartTime: '14:00',
            breakEndTime: '15:00',
          },
        ],
      });

      // password omitted => passwordHash: null
      expect(staffRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-uuid-1',
          passwordHash: null,
          email: 'carlos@clinica.com',
        }),
      );

      // staff_headquarters saved
      expect(staffHqRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          staffId: 'staff-new-1',
          headquarterId: HQ_UUID_1,
        },
      ]);

      // staff_working_hours saved (2 rows for split shift)
      expect(hoursRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          staffId: 'staff-new-1',
          headquarterId: HQ_UUID_1,
          dayOfWeek: 1,
          startTime: '09:00:00',
          endTime: '14:00:00',
        },
        {
          organizationId: 'org-uuid-1',
          staffId: 'staff-new-1',
          headquarterId: HQ_UUID_1,
          dayOfWeek: 1,
          startTime: '15:00:00',
          endTime: '18:00:00',
        },
      ]);

      // staff_permissions diff: revoke appointments:create (id 2), grant clients:create (id 3)
      expect(staffPermRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          staffId: 'staff-new-1',
          permissionId: 2,
          isGranted: false,
        },
        {
          organizationId: 'org-uuid-1',
          staffId: 'staff-new-1',
          permissionId: 3,
          isGranted: true,
        },
      ]);

      expect(result.id).toBe('staff-new-1');
      expect(result.permissions).toEqual([
        'appointments:read',
        'clients:create',
      ]);
      expect('passwordHash' in result).toBe(false);
    });

    it('throws ConflictException (409) when email is already registered', async () => {
      const mockManager = {
        getRepository: vi.fn(),
      } as unknown as EntityManager;
      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };
      const staffRepository = {
        findValidHeadquarterIdsInOrganization: vi
          .fn()
          .mockResolvedValue([HQ_UUID_1]),
        existsActiveByEmail: vi.fn().mockResolvedValue(true),
      };

      const service = new CreateStaffService(
        dataSource as unknown as DataSource,
        staffRepository as unknown as StaffRepository,
      );

      await expect(
        service.execute(OWNER_USER, {
          name: 'Carlos',
          lastName: 'Mendoza',
          email: 'dup@clinica.com',
          role: 'employee',
          idHeadquarters: [HQ_UUID_1],
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('throws BadRequestException (400) when idHeadquarters includes a cross-tenant headquarter', async () => {
      const dataSource = { transaction: vi.fn() };
      const staffRepository = {
        findValidHeadquarterIdsInOrganization: vi
          .fn()
          .mockResolvedValue([HQ_UUID_1]),
      };

      const service = new CreateStaffService(
        dataSource as unknown as DataSource,
        staffRepository as unknown as StaffRepository,
      );

      await expect(
        service.execute(OWNER_USER, {
          name: 'Carlos',
          lastName: 'Mendoza',
          email: 'carlos@clinica.com',
          role: 'employee',
          idHeadquarters: [HQ_UUID_1, HQ_UUID_2],
        }),
      ).rejects.toThrow(BadRequestException);

      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe('UpdateStaffService', () => {
    const createUpdateHarness = (existingStaff: StaffEntity | null) => {
      const staffRepo = {
        merge: vi.fn(
          (target: StaffEntity, partial: Partial<StaffEntity>) =>
            Object.assign(target, partial),
        ),
        save: vi.fn((entity: StaffEntity) => Promise.resolve(entity)),
      };

      const repoMap = new Map<unknown, unknown>([[StaffEntity, staffRepo]]);
      const mockManager = {
        getRepository: vi.fn((entity: unknown) => repoMap.get(entity)),
      } as unknown as EntityManager;

      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };

      const staffRepository = {
        findValidHeadquarterIdsInOrganization: vi
          .fn()
          .mockResolvedValue([HQ_UUID_1]),
        findActiveByIdAndOrganization: vi
          .fn()
          .mockResolvedValue(existingStaff),
        findHeadquartersByStaffIds: vi
          .fn()
          .mockResolvedValue([{ headquarterId: HQ_UUID_1 }]),
        findWorkingHoursByStaffIds: vi.fn().mockResolvedValue([]),
        findEffectivePermissionsByStaffIds: vi
          .fn()
          .mockResolvedValue([{ code: 'appointments:read' }]),
        findCurrentStatusesByStaffIds: vi.fn().mockResolvedValue([]),
      };

      const service = new UpdateStaffService(
        dataSource as unknown as DataSource,
        staffRepository as unknown as StaffRepository,
      );

      return { service, staffRepo, staffRepository, dataSource };
    };

    it('preserves existing passwordHash when password is undefined or empty string', async () => {
      const existing = buildStaffEntity({ passwordHash: 'original-hash-123' });
      const { service, staffRepo } = createUpdateHarness(existing);

      await service.execute(OWNER_USER, 'staff-uuid-2', {
        name: 'Carlos Updated',
        password: '',
      });

      expect(staffRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: 'Carlos Updated',
          passwordHash: 'original-hash-123',
        }),
      );
    });

    it('updates passwordHash with bcrypt when a new non-empty password is provided', async () => {
      const existing = buildStaffEntity({ passwordHash: 'original-hash-123' });
      const { service, staffRepo } = createUpdateHarness(existing);

      const result = await service.execute(OWNER_USER, 'staff-uuid-2', {
        password: 'NewStrongPassword99!',
      });

      const savedEntity = staffRepo.save.mock.calls[0][0] as StaffEntity;
      expect(savedEntity.passwordHash).not.toBe('original-hash-123');
      expect(savedEntity.passwordHash).toBeTruthy();
      await expect(
        bcrypt.compare('NewStrongPassword99!', savedEntity.passwordHash ?? ''),
      ).resolves.toBe(true);
      expect('passwordHash' in result).toBe(false);
    });

    it('throws BadRequestException (400) for cross-tenant idHeadquarters and NotFoundException (404) for cross-tenant staffId', async () => {
      const { service, staffRepository, dataSource } =
        createUpdateHarness(null);
      staffRepository.findValidHeadquarterIdsInOrganization.mockResolvedValueOnce(
        [],
      );

      await expect(
        service.execute(OWNER_USER, 'staff-uuid-2', {
          idHeadquarters: [HQ_UUID_2],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(dataSource.transaction).not.toHaveBeenCalled();

      await expect(
        service.execute(OWNER_USER, 'staff-other-org', { name: 'Hacked' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('DeleteStaffService', () => {
    it('blocks self-deletion with BadRequestException (400)', async () => {
      const staffRepository = {
        findActiveByIdAndOrganization: vi.fn(),
        softDeleteByIdAndOrganization: vi.fn(),
      };
      const service = new DeleteStaffService(
        staffRepository as unknown as StaffRepository,
      );

      await expect(service.execute(OWNER_USER, OWNER_USER.sub)).rejects.toThrow(
        BadRequestException,
      );
      expect(
        staffRepository.findActiveByIdAndOrganization,
      ).not.toHaveBeenCalled();
    });

    it('soft-deletes staff in same organization and throws 404 cross-tenant', async () => {
      const staffRepository = {
        findActiveByIdAndOrganization: vi.fn(),
        softDeleteByIdAndOrganization: vi.fn().mockResolvedValue(undefined),
      };
      const service = new DeleteStaffService(
        staffRepository as unknown as StaffRepository,
      );

      staffRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(
        buildStaffEntity({ id: 'staff-uuid-2' }),
      );
      await service.execute(OWNER_USER, 'staff-uuid-2');
      expect(
        staffRepository.softDeleteByIdAndOrganization,
      ).toHaveBeenCalledWith('staff-uuid-2', 'org-uuid-1');

      staffRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(null);
      await expect(
        service.execute(OWNER_USER, 'staff-other-org'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('CreateStaffTimeOffService', () => {
    it('rejects endsAt <= startsAt with BadRequestException (400)', async () => {
      const staffRepository = { findActiveByIdAndOrganization: vi.fn() };
      const timeOffRepository = { createTimeOff: vi.fn() };
      const service = new CreateStaffTimeOffService(
        staffRepository as unknown as StaffRepository,
        timeOffRepository as unknown as StaffTimeOffRepository,
      );

      await expect(
        service.execute(OWNER_USER, 'staff-uuid-2', {
          type: 'vacation',
          startsAt: '2026-07-10T10:00:00.000Z',
          endsAt: '2026-07-10T10:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(timeOffRepository.createTimeOff).not.toHaveBeenCalled();
    });

    it('creates time-off with approvedByStaffId = user.sub and throws 404 cross-tenant', async () => {
      const staffRepository = {
        findActiveByIdAndOrganization: vi.fn(),
      };
      const timeOffRepository = {
        createTimeOff: vi.fn(),
      };
      const service = new CreateStaffTimeOffService(
        staffRepository as unknown as StaffRepository,
        timeOffRepository as unknown as StaffTimeOffRepository,
      );

      staffRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(
        buildStaffEntity({ id: 'staff-uuid-2' }),
      );
      timeOffRepository.createTimeOff.mockResolvedValueOnce({
        id: 'timeoff-uuid-1',
        organizationId: 'org-uuid-1',
        staffId: 'staff-uuid-2',
        type: 'vacation',
        startsAt: new Date('2026-07-10T00:00:00.000Z'),
        endsAt: new Date('2026-07-15T23:59:59.000Z'),
        reason: 'Vacaciones',
        approvedByStaffId: OWNER_USER.sub,
        createdAt: new Date('2026-04-20T10:00:00.000Z'),
        updatedAt: new Date('2026-04-20T10:00:00.000Z'),
      } as StaffTimeOffEntity);

      const result = await service.execute(OWNER_USER, 'staff-uuid-2', {
        type: 'vacation',
        startsAt: '2026-07-10T00:00:00.000Z',
        endsAt: '2026-07-15T23:59:59.000Z',
        reason: 'Vacaciones',
      });

      expect(timeOffRepository.createTimeOff).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-uuid-1',
          staffId: 'staff-uuid-2',
          approvedByStaffId: OWNER_USER.sub,
        }),
      );
      expect(result.approvedByStaffId).toBe(OWNER_USER.sub);

      // Cross-tenant => 404
      staffRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(null);
      await expect(
        service.execute(OWNER_USER, 'staff-other-org', {
          type: 'sick',
          startsAt: '2026-07-10T00:00:00.000Z',
          endsAt: '2026-07-12T00:00:00.000Z',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
