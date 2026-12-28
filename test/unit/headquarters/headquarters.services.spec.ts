import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { HeadquarterBusinessHourEntity } from '@modules/headquarters/entities/headquarter-business-hour.entity.js';
import { HeadquarterBusinessHourEntity as HqBusinessHourEntityClass } from '@modules/headquarters/entities/headquarter-business-hour.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import type { HeadquarterRepository } from '@modules/headquarters/repositories/headquarter.repository.js';
import { CreateHeadquarterService } from '@modules/headquarters/services/create-headquarter.service.js';
import { DeleteHeadquarterService } from '@modules/headquarters/services/delete-headquarter.service.js';
import { GetHeadquarterByIdService } from '@modules/headquarters/services/get-headquarter-by-id.service.js';
import { GetHeadquartersService } from '@modules/headquarters/services/get-headquarters.service.js';
import { UpdateHeadquarterService } from '@modules/headquarters/services/update-headquarter.service.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';

const OWNER_USER: JwtPayload = {
  sub: 'staff-owner-1',
  organizationId: 'org-uuid-1',
  role: 'owner',
  email: 'owner@clinica.com',
};

const EMPLOYEE_USER: JwtPayload = {
  sub: 'staff-emp-1',
  organizationId: 'org-uuid-1',
  role: 'employee',
  email: 'emp@clinica.com',
};

const buildHeadquarterEntity = (
  overrides: Partial<HeadquarterEntity> = {},
): HeadquarterEntity =>
  ({
    id: 'hq-uuid-1',
    organizationId: 'org-uuid-1',
    name: 'Sucursal Roma',
    slug: 'sucursal-roma',
    isMain: false,
    status: 'active',
    timezone: 'America/Mexico_City',
    email: 'roma@clinica.com',
    phone: '+525512345678',
    whatsapp: null,
    imageUrl: null,
    street: 'Calle Orizaba 123',
    extNumber: '123',
    intNumber: null,
    neighborhood: 'Roma Norte',
    city: 'Ciudad de México',
    state: 'CDMX',
    zipCode: '06700',
    countryCode: 'MX',
    latitude: '19.419444',
    longitude: '-99.162778',
    createdAt: new Date('2026-04-01T10:00:00.000Z'),
    updatedAt: new Date('2026-04-01T10:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  }) as HeadquarterEntity;

describe('Headquarters Services (unit)', () => {
  describe('CreateHeadquarterService', () => {
    it('creates headquarter in transaction with continuous & split schedules, unsets previous isMain, and assigns creator in staff_headquarters', async () => {
      const hqRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) =>
          Promise.resolve(
            Object.assign(buildHeadquarterEntity(), entity, {
              id: 'hq-new-1',
              createdAt: new Date('2026-04-20T12:00:00.000Z'),
              updatedAt: new Date('2026-04-20T12:00:00.000Z'),
            }),
          ),
        ),
      };
      const hoursRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };
      const staffHqRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) => Promise.resolve(entity)),
      };

      const repoMap = new Map<unknown, unknown>([
        [HeadquarterEntity, hqRepo],
        [HqBusinessHourEntityClass, hoursRepo],
        [StaffHeadquarterEntity, staffHqRepo],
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

      const headquarterRepository = {
        existsActiveBySlug: vi.fn().mockResolvedValue(false),
        unsetMainForOrganization: vi.fn().mockResolvedValue(undefined),
      };

      const service = new CreateHeadquarterService(
        dataSource as unknown as DataSource,
        headquarterRepository as unknown as HeadquarterRepository,
      );

      const result = await service.execute(OWNER_USER, {
        name: 'Sucursal Polanco',
        isMain: true,
        street: 'Av. Masaryk 100',
        city: 'Ciudad de México',
        state: 'CDMX',
        zipCode: '11560',
        schedules: [
          {
            dayOfWeek: 'monday',
            isActive: true,
            startTime: '09:00',
            endTime: '18:00',
            breakStartTime: '14:00',
            breakEndTime: '15:00',
          },
          {
            dayOfWeek: 'tuesday',
            isActive: true,
            startTime: '10:00',
            endTime: '17:00',
          },
          {
            dayOfWeek: 'sunday',
            isActive: false,
            startTime: '09:00',
            endTime: '18:00',
          },
        ],
      });

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(
        headquarterRepository.unsetMainForOrganization,
      ).toHaveBeenCalledWith('org-uuid-1', undefined, mockManager);

      // Monday split (2 rows) + Tuesday continuous (1 row) + Sunday inactive (0 rows) = 3 rows
      const savedHourEntities = hoursRepo.save.mock.calls[0][0] as Array<{
        dayOfWeek: number;
        startTime: string;
        endTime: string;
      }>;
      expect(savedHourEntities).toHaveLength(3);
      expect(savedHourEntities).toEqual([
        {
          organizationId: 'org-uuid-1',
          headquarterId: 'hq-new-1',
          dayOfWeek: 1,
          startTime: '09:00:00',
          endTime: '14:00:00',
        },
        {
          organizationId: 'org-uuid-1',
          headquarterId: 'hq-new-1',
          dayOfWeek: 1,
          startTime: '15:00:00',
          endTime: '18:00:00',
        },
        {
          organizationId: 'org-uuid-1',
          headquarterId: 'hq-new-1',
          dayOfWeek: 2,
          startTime: '10:00:00',
          endTime: '17:00:00',
        },
      ]);

      expect(staffHqRepo.save).toHaveBeenCalledWith({
        organizationId: 'org-uuid-1',
        staffId: 'staff-owner-1',
        headquarterId: 'hq-new-1',
      });

      expect(result.id).toBe('hq-new-1');
      expect(result.idOrganization).toBe('org-uuid-1');
      expect(result.isMain).toBe(true);
      expect(result.schedules).toHaveLength(7);
      expect(result.schedules[0]).toEqual({
        dayOfWeek: 'monday',
        isActive: true,
        startTime: '09:00',
        endTime: '18:00',
        breakStartTime: '14:00',
        breakEndTime: '15:00',
      });
      expect(result.schedules[1]).toEqual({
        dayOfWeek: 'tuesday',
        isActive: true,
        startTime: '10:00',
        endTime: '17:00',
      });
      expect(result.schedules[6].isActive).toBe(false);
    });
  });

  describe('UpdateHeadquarterService', () => {
    it('updates headquarter and replaces business hours inside a transaction', async () => {
      const existing = buildHeadquarterEntity();
      const hqRepo = {
        merge: vi.fn(
          (target: HeadquarterEntity, partial: Partial<HeadquarterEntity>) =>
            Object.assign(target, partial),
        ),
        save: vi.fn((entity: HeadquarterEntity) => Promise.resolve(entity)),
      };
      const hoursRepo = {
        delete: vi.fn().mockResolvedValue(undefined),
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };

      const repoMap = new Map<unknown, unknown>([
        [HeadquarterEntity, hqRepo],
        [HqBusinessHourEntityClass, hoursRepo],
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

      const headquarterRepository = {
        findActiveByIdAndOrganization: vi.fn().mockResolvedValue(existing),
        existsActiveBySlug: vi.fn().mockResolvedValue(false),
        unsetMainForOrganization: vi.fn().mockResolvedValue(undefined),
      };

      const service = new UpdateHeadquarterService(
        dataSource as unknown as DataSource,
        headquarterRepository as unknown as HeadquarterRepository,
      );

      const result = await service.execute(OWNER_USER, 'hq-uuid-1', {
        name: 'Sucursal Roma Sur',
        schedules: [
          {
            dayOfWeek: 'friday',
            isActive: true,
            startTime: '08:00',
            endTime: '16:00',
          },
        ],
      });

      expect(hoursRepo.delete).toHaveBeenCalledWith({
        organizationId: 'org-uuid-1',
        headquarterId: 'hq-uuid-1',
      });
      expect(hoursRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          headquarterId: 'hq-uuid-1',
          dayOfWeek: 5,
          startTime: '08:00:00',
          endTime: '16:00:00',
        },
      ]);
      expect(result.name).toBe('Sucursal Roma Sur');
      expect(result.schedules[4]).toEqual({
        dayOfWeek: 'friday',
        isActive: true,
        startTime: '08:00',
        endTime: '16:00',
      });
    });

    it('throws 404 NotFoundException on cross-tenant headquarter update', async () => {
      const mockManager = {
        getRepository: vi.fn(),
      } as unknown as EntityManager;

      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };

      const headquarterRepository = {
        findActiveByIdAndOrganization: vi.fn().mockResolvedValue(null),
      };

      const service = new UpdateHeadquarterService(
        dataSource as unknown as DataSource,
        headquarterRepository as unknown as HeadquarterRepository,
      );

      await expect(
        service.execute(OWNER_USER, 'hq-other-org', { name: 'Hacked' }),
      ).rejects.toThrow(NotFoundException);

      expect(
        headquarterRepository.findActiveByIdAndOrganization,
      ).toHaveBeenCalledWith('hq-other-org', 'org-uuid-1', mockManager);
    });
  });

  describe('DeleteHeadquarterService', () => {
    it('throws BadRequestException (400) when trying to delete the only active headquarter', async () => {
      const headquarterRepository = {
        findActiveByIdAndOrganization: vi
          .fn()
          .mockResolvedValue(buildHeadquarterEntity({ status: 'active' })),
        countActiveHeadquartersByOrganization: vi.fn().mockResolvedValue(1),
        softDeleteByIdAndOrganization: vi.fn(),
      };

      const service = new DeleteHeadquarterService(
        headquarterRepository as unknown as HeadquarterRepository,
      );

      await expect(service.execute(OWNER_USER, 'hq-uuid-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(
        headquarterRepository.softDeleteByIdAndOrganization,
      ).not.toHaveBeenCalled();
    });

    it('soft-deletes headquarter when organization has more than 1 active headquarter', async () => {
      const headquarterRepository = {
        findActiveByIdAndOrganization: vi
          .fn()
          .mockResolvedValue(buildHeadquarterEntity({ status: 'active' })),
        countActiveHeadquartersByOrganization: vi.fn().mockResolvedValue(2),
        softDeleteByIdAndOrganization: vi.fn().mockResolvedValue(undefined),
      };

      const service = new DeleteHeadquarterService(
        headquarterRepository as unknown as HeadquarterRepository,
      );

      await service.execute(OWNER_USER, 'hq-uuid-1');

      expect(
        headquarterRepository.softDeleteByIdAndOrganization,
      ).toHaveBeenCalledWith('hq-uuid-1', 'org-uuid-1');
    });

    it('throws 404 NotFoundException when headquarter belongs to another organization', async () => {
      const headquarterRepository = {
        findActiveByIdAndOrganization: vi.fn().mockResolvedValue(null),
        softDeleteByIdAndOrganization: vi.fn(),
      };

      const service = new DeleteHeadquarterService(
        headquarterRepository as unknown as HeadquarterRepository,
      );

      await expect(
        service.execute(OWNER_USER, 'hq-other-org'),
      ).rejects.toThrow(NotFoundException);
      expect(
        headquarterRepository.softDeleteByIdAndOrganization,
      ).not.toHaveBeenCalled();
    });
  });

  describe('GetHeadquarterByIdService & GetHeadquartersService', () => {
    it('throws 404 NotFoundException for cross-tenant or unassigned employee in GetHeadquarterByIdService', async () => {
      const headquarterRepository = {
        findActiveByIdAndOrganization: vi.fn(),
        isHeadquarterAssignedToStaff: vi.fn(),
        findBusinessHoursByHeadquarterIds: vi.fn(),
      };

      const service = new GetHeadquarterByIdService(
        headquarterRepository as unknown as HeadquarterRepository,
      );

      // Cross-tenant => null => 404
      headquarterRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(
        null,
      );
      await expect(
        service.execute(OWNER_USER, 'hq-other-org'),
      ).rejects.toThrow(NotFoundException);

      // Employee not assigned to this headquarter => 404
      headquarterRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(
        buildHeadquarterEntity(),
      );
      headquarterRepository.isHeadquarterAssignedToStaff.mockResolvedValueOnce(
        false,
      );
      await expect(
        service.execute(EMPLOYEE_USER, 'hq-uuid-1'),
      ).rejects.toThrow(NotFoundException);

      expect(
        headquarterRepository.isHeadquarterAssignedToStaff,
      ).toHaveBeenCalledWith('staff-emp-1', 'hq-uuid-1', 'org-uuid-1');
    });

    it('restricts GetHeadquartersService to assigned staff_headquarters for non-admin roles', async () => {
      const hq = buildHeadquarterEntity({ id: 'hq-assigned-1' });
      const businessHours: HeadquarterBusinessHourEntity[] = [
        {
          headquarterId: 'hq-assigned-1',
          dayOfWeek: 1,
          startTime: '09:00:00',
          endTime: '18:00:00',
        } as HeadquarterBusinessHourEntity,
      ];

      const headquarterRepository = {
        findAssignedHeadquarterIdsForStaff: vi
          .fn()
          .mockResolvedValue(['hq-assigned-1']),
        findPaginatedByOrganization: vi.fn().mockResolvedValue([[hq], 1]),
        findBusinessHoursByHeadquarterIds: vi
          .fn()
          .mockResolvedValue(businessHours),
      };

      const service = new GetHeadquartersService(
        headquarterRepository as unknown as HeadquarterRepository,
      );

      const result = await service.execute(EMPLOYEE_USER, {
        page: 1,
        limit: 10,
      });

      expect(
        headquarterRepository.findAssignedHeadquarterIdsForStaff,
      ).toHaveBeenCalledWith('staff-emp-1', 'org-uuid-1');
      expect(
        headquarterRepository.findPaginatedByOrganization,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-uuid-1',
          allowedHeadquarterIds: ['hq-assigned-1'],
        }),
      );
      expect(result.totalDocs).toBe(1);
      expect(result.docs[0].id).toBe('hq-assigned-1');
      expect(result.docs[0].schedules[0].isActive).toBe(true);
    });
  });
});
