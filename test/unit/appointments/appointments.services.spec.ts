import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { AppointmentServiceEntity } from '@modules/appointments/entities/appointment-service.entity.js';
import { AppointmentEntity } from '@modules/appointments/entities/appointment.entity.js';
import { PaymentEntity } from '@modules/appointments/entities/payment.entity.js';
import type {
  AppointmentRepository,
  AppointmentSummaryRow,
  ServiceCatalogSnapshotRow,
} from '@modules/appointments/repositories/appointment.repository.js';
import type { PaymentRepository } from '@modules/appointments/repositories/payment.repository.js';
import { CreateAppointmentService } from '@modules/appointments/services/create-appointment.service.js';
import { DeleteAppointmentService } from '@modules/appointments/services/delete-appointment.service.js';
import { RecordAppointmentPaymentService } from '@modules/appointments/services/record-appointment-payment.service.js';
import { UpdateAppointmentStatusService } from '@modules/appointments/services/update-appointment-status.service.js';
import { resolveAppointmentItemSnapshots } from '@modules/appointments/utils/appointment-calculator.util.js';

const OWNER_USER: JwtPayload = {
  sub: 'staff-owner-1',
  organizationId: 'org-uuid-1',
  role: 'owner',
  email: 'owner@clinica.com',
};

const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
const CLIENT_UUID_1 = '66666666-6666-4666-8666-666666666666';
const STAFF_UUID_1 = '33333333-3333-4333-8333-333333333333';
const SVC_UUID_1 = '55555555-5555-4555-8555-555555555555';
const SVC_UUID_2 = '88888888-8888-4888-8888-888888888888';
const APT_UUID_1 = '99999999-9999-4999-8999-999999999999';

const buildAppointmentEntity = (
  overrides: Partial<AppointmentEntity> = {},
): AppointmentEntity =>
  Object.assign(new AppointmentEntity(), {
    id: APT_UUID_1,
    organizationId: 'org-uuid-1',
    headquarterId: HQ_UUID_1,
    clientId: CLIENT_UUID_1,
    staffId: STAFF_UUID_1,
    status: 'pending',
    source: 'admin',
    startAt: new Date('2026-05-10T16:00:00.000Z'),
    endAt: new Date('2026-05-10T17:00:00.000Z'),
    currency: 'MXN',
    discountPercent: '0.00',
    notes: null,
    cancellationReason: null,
    cancelledAt: null,
    rescheduledFromId: null,
    reminderSentAt: null,
    createdByStaffId: OWNER_USER.sub,
    createdAt: new Date('2026-04-20T10:00:00.000Z'),
    updatedAt: new Date('2026-04-20T10:00:00.000Z'),
    ...overrides,
  });

const emptyRelatedBatch = {
  headquarterMap: new Map([[HQ_UUID_1, 'Sede Matriz']]),
  clientMap: new Map([
    [CLIENT_UUID_1, { name: 'Sofía Ramírez', phone: '+525512345678' }],
  ]),
  staffMap: new Map([[STAFF_UUID_1, 'Dr. Carlos']]),
};

describe('Appointments Module (unit)', () => {
  describe('resolveAppointmentItemSnapshots', () => {
    it('resolves price_override over base price, preserves unitDurationMinutes and line discounts', () => {
      const catalog: ServiceCatalogSnapshotRow[] = [
        {
          id: SVC_UUID_1,
          name: 'Limpieza Dental',
          price: 800,
          priceOverride: 950,
          discountPercent: 5,
          durationMinutes: 45,
        },
        {
          id: SVC_UUID_2,
          name: 'Radiografía',
          price: 400,
          priceOverride: null,
          discountPercent: 0,
          durationMinutes: 15,
        },
      ];

      const snapshots = resolveAppointmentItemSnapshots(
        [
          { idService: SVC_UUID_1, quantity: 1 },
          { idService: SVC_UUID_2, quantity: 2, discountPercent: 10 },
        ],
        catalog,
      );

      expect(snapshots).toEqual([
        {
          serviceId: SVC_UUID_1,
          serviceName: 'Limpieza Dental',
          quantity: 1,
          unitPrice: 950,
          unitDurationMinutes: 45,
          discountPercent: 5,
        },
        {
          serviceId: SVC_UUID_2,
          serviceName: 'Radiografía',
          quantity: 2,
          unitPrice: 400,
          unitDurationMinutes: 15,
          discountPercent: 10,
        },
      ]);
    });

    it('rejects duplicate idService in items[] with BadRequestException (400)', () => {
      const catalog: ServiceCatalogSnapshotRow[] = [
        {
          id: SVC_UUID_1,
          name: 'Limpieza Dental',
          price: 800,
          priceOverride: null,
          discountPercent: 0,
          durationMinutes: 45,
        },
      ];

      expect(() =>
        resolveAppointmentItemSnapshots(
          [{ idService: SVC_UUID_1 }, { idService: SVC_UUID_1 }],
          catalog,
        ),
      ).toThrow(BadRequestException);
    });
  });

  describe('CreateAppointmentService', () => {
    const buildHarness = () => {
      const aptRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) =>
          Promise.resolve(
            Object.assign(buildAppointmentEntity(), entity, {
              id: APT_UUID_1,
            }),
          ),
        ),
      };
      const itemRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: Array<Record<string, unknown>>) =>
          Promise.resolve(
            entities.map((entity, idx) =>
              Object.assign(new AppointmentServiceEntity(), entity, {
                id: `item-${String(idx + 1)}`,
              }),
            ),
          ),
        ),
      };

      const repoMap = new Map<unknown, unknown>([
        [AppointmentEntity, aptRepo],
        [AppointmentServiceEntity, itemRepo],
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

      const appointmentRepository = {
        headquarterBelongsToOrganization: vi.fn().mockResolvedValue(true),
        clientBelongsToOrganization: vi.fn().mockResolvedValue(true),
        staffBelongsToOrganization: vi.fn().mockResolvedValue(true),
        hasHeadquarterClosure: vi.fn().mockResolvedValue(false),
        hasStaffTimeOff: vi.fn().mockResolvedValue(false),
        hasOverlappingActiveAppointment: vi.fn().mockResolvedValue(false),
        findServicesForSnapshot: vi.fn().mockResolvedValue([
          {
            id: SVC_UUID_1,
            name: 'Limpieza Dental',
            price: 800,
            priceOverride: 900,
            discountPercent: 0,
            durationMinutes: 45,
          },
          {
            id: SVC_UUID_2,
            name: 'Flúor',
            price: 200,
            priceOverride: null,
            discountPercent: 0,
            durationMinutes: 15,
          },
        ] satisfies ServiceCatalogSnapshotRow[]),
        findOrganizationDefaultCurrency: vi.fn().mockResolvedValue('MXN'),
        findSummariesByAppointmentIds: vi.fn().mockResolvedValue(
          new Map<string, AppointmentSummaryRow>([
            [
              APT_UUID_1,
              {
                appointmentId: APT_UUID_1,
                durationMinutes: 60,
                subtotal: 1100,
                discountPercent: 10,
                finalPrice: 990,
                amountPaid: 0,
                paymentStatus: 'pending',
              },
            ],
          ]),
        ),
        findRelatedEntitiesBatch: vi.fn().mockResolvedValue(emptyRelatedBatch),
      };

      const service = new CreateAppointmentService(
        dataSource as unknown as DataSource,
        appointmentRepository as unknown as AppointmentRepository,
      );

      return { service, dataSource, appointmentRepository, itemRepo };
    };

    it('creates multi-service appointment respecting price_override and global discount', async () => {
      const { service, itemRepo } = buildHarness();

      const result = await service.execute(OWNER_USER, {
        idHeadquarter: HQ_UUID_1,
        idClient: CLIENT_UUID_1,
        idStaff: STAFF_UUID_1,
        startAt: '2026-05-10T16:00:00.000Z',
        endAt: '2026-05-10T17:00:00.000Z',
        discountPercent: 10,
        items: [{ idService: SVC_UUID_1 }, { idService: SVC_UUID_2 }],
      });

      expect(itemRepo.save).toHaveBeenCalledWith([
        expect.objectContaining({
          serviceId: SVC_UUID_1,
          unitPrice: '900.00',
          unitDurationMinutes: 45,
        }),
        expect.objectContaining({
          serviceId: SVC_UUID_2,
          unitPrice: '200.00',
          unitDurationMinutes: 15,
        }),
      ]);
      expect(result.subtotal).toBe(1100);
      expect(result.finalPrice).toBe(990);
      expect(result.discountPercent).toBe(10);
      expect(result.durationMinutes).toBe(60);
    });

    it('supports endAt = null (skips active appointment overlap check) and rejects endAt <= startAt (400)', async () => {
      const { service, appointmentRepository, dataSource } = buildHarness();

      // endAt <= startAt => 400
      await expect(
        service.execute(OWNER_USER, {
          idHeadquarter: HQ_UUID_1,
          idClient: CLIENT_UUID_1,
          idStaff: STAFF_UUID_1,
          startAt: '2026-05-10T16:00:00.000Z',
          endAt: '2026-05-10T16:00:00.000Z',
          items: [{ idService: SVC_UUID_1 }],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(dataSource.transaction).not.toHaveBeenCalled();

      // endAt = null => succeeds without calling hasOverlappingActiveAppointment
      const result = await service.execute(OWNER_USER, {
        idHeadquarter: HQ_UUID_1,
        idClient: CLIENT_UUID_1,
        idStaff: STAFF_UUID_1,
        startAt: '2026-05-10T16:00:00.000Z',
        endAt: null,
        items: [{ idService: SVC_UUID_1 }],
      });

      expect(result.endAt).toBeNull();
      expect(
        appointmentRepository.hasOverlappingActiveAppointment,
      ).not.toHaveBeenCalled();
    });

    it('throws 409 ConflictException on headquarter closure, staff time off, or overlapping active appointment', async () => {
      const { service, appointmentRepository } = buildHarness();
      const baseDto = {
        idHeadquarter: HQ_UUID_1,
        idClient: CLIENT_UUID_1,
        idStaff: STAFF_UUID_1,
        startAt: '2026-05-10T16:00:00.000Z',
        endAt: '2026-05-10T17:00:00.000Z',
        items: [{ idService: SVC_UUID_1 }],
      };

      // Headquarter closure => 409
      appointmentRepository.hasHeadquarterClosure.mockResolvedValueOnce(true);
      await expect(service.execute(OWNER_USER, baseDto)).rejects.toThrow(
        ConflictException,
      );

      // Staff time off => 409
      appointmentRepository.hasStaffTimeOff.mockResolvedValueOnce(true);
      await expect(service.execute(OWNER_USER, baseDto)).rejects.toThrow(
        ConflictException,
      );

      // Overlapping appointment => 409
      appointmentRepository.hasOverlappingActiveAppointment.mockResolvedValueOnce(
        true,
      );
      await expect(service.execute(OWNER_USER, baseDto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('RecordAppointmentPaymentService', () => {
    it('records partial/full payment returning derived amountPaid & paymentStatus, and blocks refund > netPaid (400)', async () => {
      const payRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) =>
          Promise.resolve(
            Object.assign(new PaymentEntity(), entity, {
              id: 'pay-1',
              createdAt: new Date('2026-04-20T10:00:00.000Z'),
            }),
          ),
        ),
      };
      const repoMap = new Map<unknown, unknown>([[PaymentEntity, payRepo]]);
      const mockManager = {
        getRepository: vi.fn((entity: unknown) => repoMap.get(entity)),
      } as unknown as EntityManager;

      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };

      const appointmentRepository = {
        findByIdAndOrganization: vi
          .fn()
          .mockResolvedValue(buildAppointmentEntity()),
        findSummariesByAppointmentIds: vi.fn().mockResolvedValue(
          new Map<string, AppointmentSummaryRow>([
            [
              APT_UUID_1,
              {
                appointmentId: APT_UUID_1,
                durationMinutes: 60,
                subtotal: 1000,
                discountPercent: 0,
                finalPrice: 1000,
                amountPaid: 400,
                paymentStatus: 'partial',
              },
            ],
          ]),
        ),
        findItemsByAppointmentIds: vi.fn().mockResolvedValue([]),
        findRelatedEntitiesBatch: vi.fn().mockResolvedValue(emptyRelatedBatch),
      };

      const paymentRepository = {
        getNetAmountPaid: vi.fn().mockResolvedValue(400),
        findByAppointmentIds: vi.fn().mockResolvedValue([]),
      };

      const service = new RecordAppointmentPaymentService(
        dataSource as unknown as DataSource,
        appointmentRepository as unknown as AppointmentRepository,
        paymentRepository as unknown as PaymentRepository,
      );

      // Partial payment => amountPaid = 400, paymentStatus = 'partial'
      const res = await service.execute(OWNER_USER, APT_UUID_1, {
        method: 'card',
        amount: 400,
      });
      expect(res.amountPaid).toBe(400);
      expect(res.paymentStatus).toBe('partial');

      // Refund > netPaid (500 > 400) => 400 BadRequestException
      await expect(
        service.execute(OWNER_USER, APT_UUID_1, {
          kind: 'refund',
          method: 'card',
          amount: 500,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('UpdateAppointmentStatusService & DeleteAppointmentService', () => {
    it('sets cancellationReason on cancelled and clears it on non-cancelled status', async () => {
      const existing = buildAppointmentEntity();
      const appointmentRepository = {
        findByIdAndOrganization: vi.fn().mockResolvedValue(existing),
        save: vi.fn((entity: AppointmentEntity) => Promise.resolve(entity)),
        findSummariesByAppointmentIds: vi.fn().mockResolvedValue(new Map()),
        findItemsByAppointmentIds: vi.fn().mockResolvedValue([]),
        findRelatedEntitiesBatch: vi.fn().mockResolvedValue(emptyRelatedBatch),
      };
      const paymentRepository = {
        findByAppointmentIds: vi.fn().mockResolvedValue([]),
      };

      const service = new UpdateAppointmentStatusService(
        appointmentRepository as unknown as AppointmentRepository,
        paymentRepository as unknown as PaymentRepository,
      );

      const cancelled = await service.execute(OWNER_USER, APT_UUID_1, {
        status: 'cancelled',
        cancellationReason: 'Cliente reagendó',
      });
      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.cancellationReason).toBe('Cliente reagendó');
      expect(cancelled.cancelledAt).not.toBeNull();

      const confirmed = await service.execute(OWNER_USER, APT_UUID_1, {
        status: 'confirmed',
      });
      expect(confirmed.status).toBe('confirmed');
      expect(confirmed.cancellationReason).toBeNull();
      expect(confirmed.cancelledAt).toBeNull();
    });

    it('blocks DeleteAppointmentService with 400 when appointment has recorded payments, and throws 404 cross-tenant', async () => {
      const appointmentRepository = {
        findByIdAndOrganization: vi.fn(),
        delete: vi.fn(),
      };
      const paymentRepository = {
        countByAppointment: vi.fn(),
      };

      const service = new DeleteAppointmentService(
        appointmentRepository as unknown as AppointmentRepository,
        paymentRepository as unknown as PaymentRepository,
      );

      // Has payments => 400
      appointmentRepository.findByIdAndOrganization.mockResolvedValueOnce(
        buildAppointmentEntity(),
      );
      paymentRepository.countByAppointment.mockResolvedValueOnce(1);
      await expect(service.execute(OWNER_USER, APT_UUID_1)).rejects.toThrow(
        BadRequestException,
      );
      expect(appointmentRepository.delete).not.toHaveBeenCalled();

      // Cross-tenant => 404
      appointmentRepository.findByIdAndOrganization.mockResolvedValueOnce(null);
      await expect(
        service.execute(OWNER_USER, 'apt-other-org'),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws 404 NotFoundException when an employee tries to update status or record payment on an unassigned headquarter', async () => {
      const employeeUser: JwtPayload = {
        sub: 'staff-emp-1',
        organizationId: 'org-uuid-1',
        role: 'employee',
        email: 'emp@clinica.com',
      };
      const otherHqId = '22222222-2222-4222-8222-222222222222';
      const appointmentInOtherHq = buildAppointmentEntity({
        headquarterId: otherHqId,
      });

      const appointmentRepository = {
        findByIdAndOrganization: vi
          .fn()
          .mockResolvedValue(appointmentInOtherHq),
        findAssignedHeadquarterIdsForStaff: vi
          .fn()
          .mockResolvedValue([HQ_UUID_1]),
        save: vi.fn(),
      };
      const paymentRepository = {
        getNetAmountPaid: vi.fn(),
        findByAppointmentIds: vi.fn(),
      };

      const statusService = new UpdateAppointmentStatusService(
        appointmentRepository as unknown as AppointmentRepository,
        paymentRepository as unknown as PaymentRepository,
      );

      await expect(
        statusService.execute(employeeUser, APT_UUID_1, {
          status: 'confirmed',
        }),
      ).rejects.toThrow(NotFoundException);
      expect(appointmentRepository.save).not.toHaveBeenCalled();

      const getRepositoryMock = vi.fn();
      const mockManager = {
        getRepository: getRepositoryMock,
      } as unknown as EntityManager;
      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };

      const paymentService = new RecordAppointmentPaymentService(
        dataSource as unknown as DataSource,
        appointmentRepository as unknown as AppointmentRepository,
        paymentRepository as unknown as PaymentRepository,
      );

      await expect(
        paymentService.execute(employeeUser, APT_UUID_1, {
          method: 'cash',
          amount: 200,
        }),
      ).rejects.toThrow(NotFoundException);
      expect(getRepositoryMock).not.toHaveBeenCalled();
    });
  });
});
