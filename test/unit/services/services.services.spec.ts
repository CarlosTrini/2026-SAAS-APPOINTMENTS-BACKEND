import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { ServiceCategoryEntity } from '@modules/services/entities/service-category.entity.js';
import { ServiceHeadquarterEntity } from '@modules/services/entities/service-headquarter.entity.js';
import { ServiceStaffEntity } from '@modules/services/entities/service-staff.entity.js';
import { ServiceEntity } from '@modules/services/entities/service.entity.js';
import type { ServiceCategoryRepository } from '@modules/services/repositories/service-category.repository.js';
import type { ServiceRepository } from '@modules/services/repositories/service.repository.js';
import { CreateServiceCategoryService } from '@modules/services/services/create-service-category.service.js';
import { CreateServiceService } from '@modules/services/services/create-service.service.js';
import { DeleteServiceService } from '@modules/services/services/delete-service.service.js';
import { UpdateServiceService } from '@modules/services/services/update-service.service.js';

const OWNER_USER: JwtPayload = {
  sub: 'staff-owner-1',
  organizationId: 'org-uuid-1',
  role: 'owner',
  email: 'owner@clinica.com',
};

const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
const HQ_UUID_2 = '22222222-2222-4222-8222-222222222222';
const STAFF_UUID_1 = '33333333-3333-4333-8333-333333333333';
const CAT_UUID_1 = '44444444-4444-4444-8444-444444444444';

const buildServiceEntity = (
  overrides: Partial<ServiceEntity> = {},
): ServiceEntity =>
  Object.assign(new ServiceEntity(), {
    id: 'svc-uuid-1',
    organizationId: 'org-uuid-1',
    categoryId: CAT_UUID_1,
    category: null,
    name: 'Limpieza Dental',
    description: 'Limpieza profunda',
    price: '800.00',
    discountPercent: '10.00',
    durationMinutes: 45,
    imageUrl: null,
    isAvailable: true,
    createdAt: new Date('2026-04-01T10:00:00.000Z'),
    updatedAt: new Date('2026-04-01T10:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  });

describe('Services Module (unit)', () => {
  describe('CreateServiceService', () => {
    const buildHarness = () => {
      const serviceRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) =>
          Promise.resolve(
            Object.assign(buildServiceEntity(), entity, {
              id: 'svc-new-1',
              createdAt: new Date('2026-04-20T10:00:00.000Z'),
              updatedAt: new Date('2026-04-20T10:00:00.000Z'),
            }),
          ),
        ),
      };
      const shRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };
      const ssRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };

      const repoMap = new Map<unknown, unknown>([
        [ServiceEntity, serviceRepo],
        [ServiceHeadquarterEntity, shRepo],
        [ServiceStaffEntity, ssRepo],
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

      const serviceRepository = {
        findValidHeadquarterIdsInOrganization: vi
          .fn()
          .mockResolvedValue([HQ_UUID_1, HQ_UUID_2]),
        findValidStaffIdsInOrganization: vi
          .fn()
          .mockResolvedValue([STAFF_UUID_1]),
        existsActiveByName: vi.fn().mockResolvedValue(false),
      };

      const categoryRepository = {
        findByIdAndOrganization: vi.fn().mockResolvedValue({
          id: CAT_UUID_1,
          organizationId: 'org-uuid-1',
          name: 'Odontología General',
        }),
      };

      const service = new CreateServiceService(
        dataSource as unknown as DataSource,
        serviceRepository as unknown as ServiceRepository,
        categoryRepository as unknown as ServiceCategoryRepository,
      );

      return {
        service,
        dataSource,
        serviceRepository,
        categoryRepository,
        serviceRepo,
        shRepo,
        ssRepo,
      };
    };

    it('rejects durationMinutes outside 5..1440 and discountPercent outside 0..100 with BadRequestException (400)', async () => {
      const { service, dataSource } = buildHarness();

      await expect(
        service.execute(OWNER_USER, {
          name: 'Servicio Rápido',
          price: 100,
          durationMinutes: 4,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.execute(OWNER_USER, {
          name: 'Servicio Largo',
          price: 100,
          durationMinutes: 1441,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.execute(OWNER_USER, {
          name: 'Descuento Negativo',
          price: 100,
          discountPercent: -5,
          durationMinutes: 30,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.execute(OWNER_USER, {
          name: 'Descuento Excesivo',
          price: 100,
          discountPercent: 105,
          durationMinutes: 30,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('persists services, service_headquarters (with priceOverride & null), and service_staff in transaction and computes finalPrice', async () => {
      const { service, shRepo, ssRepo } = buildHarness();

      const result = await service.execute(OWNER_USER, {
        name: 'Limpieza Dental',
        categoryId: CAT_UUID_1,
        price: 800,
        discountPercent: 10,
        durationMinutes: 45,
        idHeadquarters: [HQ_UUID_1, HQ_UUID_2],
        idStaff: [STAFF_UUID_1],
        priceOverrides: {
          [HQ_UUID_1]: 950,
        },
      });

      expect(shRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          serviceId: 'svc-new-1',
          headquarterId: HQ_UUID_1,
          priceOverride: '950.00',
          isAvailable: true,
        },
        {
          organizationId: 'org-uuid-1',
          serviceId: 'svc-new-1',
          headquarterId: HQ_UUID_2,
          priceOverride: null,
          isAvailable: true,
        },
      ]);

      expect(ssRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          serviceId: 'svc-new-1',
          staffId: STAFF_UUID_1,
        },
      ]);

      expect(result.price).toBe(800);
      expect(result.discountPercent).toBe(10);
      expect(result.finalPrice).toBe(720);
      expect(result.priceOverrides).toEqual({ [HQ_UUID_1]: 950 });
      expect(result.idHeadquarters).toEqual([HQ_UUID_1, HQ_UUID_2]);
      expect(result.idStaff).toEqual([STAFF_UUID_1]);
      expect(result.categoryName).toBe('Odontología General');
    });

    it('rejects negative priceOverrides or override for headquarter not in idHeadquarters (400)', async () => {
      const { service, dataSource } = buildHarness();

      await expect(
        service.execute(OWNER_USER, {
          name: 'Blanqueamiento',
          price: 1000,
          durationMinutes: 60,
          idHeadquarters: [HQ_UUID_1],
          priceOverrides: { [HQ_UUID_1]: -10 },
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.execute(OWNER_USER, {
          name: 'Blanqueamiento',
          price: 1000,
          durationMinutes: 60,
          idHeadquarters: [HQ_UUID_1],
          priceOverrides: { [HQ_UUID_2]: 1200 },
        }),
      ).rejects.toThrow(BadRequestException);

      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('throws ConflictException (409) on duplicate service name and BadRequestException (400) on cross-tenant headquarters', async () => {
      const { service, serviceRepository, dataSource } = buildHarness();

      // Cross-tenant headquarter => 400
      serviceRepository.findValidHeadquarterIdsInOrganization.mockResolvedValueOnce(
        [HQ_UUID_1],
      );
      await expect(
        service.execute(OWNER_USER, {
          name: 'Ortodoncia',
          price: 1500,
          durationMinutes: 60,
          idHeadquarters: [HQ_UUID_1, HQ_UUID_2],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(dataSource.transaction).not.toHaveBeenCalled();

      // Duplicate name => 409
      serviceRepository.existsActiveByName.mockResolvedValueOnce(true);
      await expect(
        service.execute(OWNER_USER, {
          name: 'Limpieza Dental',
          price: 800,
          durationMinutes: 45,
          idHeadquarters: [HQ_UUID_1, HQ_UUID_2],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('CreateServiceCategoryService', () => {
    it('creates a category and throws ConflictException (409) when name already exists in organization', async () => {
      const categoryRepository = {
        existsByNameInOrganization: vi.fn(),
        createCategory: vi.fn(),
      };
      const service = new CreateServiceCategoryService(
        categoryRepository as unknown as ServiceCategoryRepository,
      );

      categoryRepository.existsByNameInOrganization.mockResolvedValueOnce(
        false,
      );
      categoryRepository.createCategory.mockResolvedValueOnce(
        Object.assign(new ServiceCategoryEntity(), {
          id: CAT_UUID_1,
          organizationId: 'org-uuid-1',
          name: 'Estética Dental',
          sortOrder: 1,
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-20T10:00:00.000Z'),
        }),
      );

      const created = await service.execute(OWNER_USER, {
        name: 'Estética Dental',
        sortOrder: 1,
      });
      expect(created.id).toBe(CAT_UUID_1);
      expect(created.name).toBe('Estética Dental');

      // Duplicate => 409
      categoryRepository.existsByNameInOrganization.mockResolvedValueOnce(true);
      await expect(
        service.execute(OWNER_USER, { name: 'Estética Dental' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('UpdateServiceService & DeleteServiceService', () => {
    it('throws 404 NotFoundException on cross-tenant update', async () => {
      const mockManager = {
        getRepository: vi.fn(),
      } as unknown as EntityManager;
      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };
      const serviceRepository = {
        findActiveByIdAndOrganization: vi.fn().mockResolvedValue(null),
      };
      const categoryRepository = {};

      const service = new UpdateServiceService(
        dataSource as unknown as DataSource,
        serviceRepository as unknown as ServiceRepository,
        categoryRepository as unknown as ServiceCategoryRepository,
      );

      await expect(
        service.execute(OWNER_USER, 'svc-other-org', { name: 'Hacked' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('soft-deletes service in same organization and throws 404 cross-tenant', async () => {
      const serviceRepository = {
        findActiveByIdAndOrganization: vi.fn(),
        softDeleteByIdAndOrganization: vi.fn().mockResolvedValue(undefined),
      };
      const service = new DeleteServiceService(
        serviceRepository as unknown as ServiceRepository,
      );

      serviceRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(
        buildServiceEntity({ id: 'svc-uuid-1' }),
      );
      await service.execute(OWNER_USER, 'svc-uuid-1');
      expect(
        serviceRepository.softDeleteByIdAndOrganization,
      ).toHaveBeenCalledWith('svc-uuid-1', 'org-uuid-1');

      serviceRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(null);
      await expect(
        service.execute(OWNER_USER, 'svc-other-org'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
