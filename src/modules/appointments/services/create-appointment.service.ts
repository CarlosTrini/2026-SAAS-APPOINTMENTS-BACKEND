import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { AppointmentEnrichedResponseDto } from '../dtos/appointment-response.dto.js';
import type { CreateAppointmentDto } from '../dtos/create-appointment.dto.js';
import { AppointmentServiceEntity } from '../entities/appointment-service.entity.js';
import { AppointmentEntity } from '../entities/appointment.entity.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';
import {
  resolveAppointmentItemSnapshots,
  validateAppointmentTimeRange,
} from '../utils/appointment-calculator.util.js';
import { mapAppointmentToEnrichedDto } from '../utils/appointment-mapper.util.js';

@Injectable()
export class CreateAppointmentService {
  private readonly logger = new Logger(CreateAppointmentService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly appointmentRepository: AppointmentRepository,
  ) {}

  // Valida disponibilidad (cierres, ausencias, traslapes) y crea en transacción la cita con snapshot de servicios.
  async execute(
    user: JwtPayload,
    dto: CreateAppointmentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    const startAt = new Date(dto.startAt);
    const endAt =
      dto.endAt !== undefined && dto.endAt !== null
        ? new Date(dto.endAt)
        : null;

    validateAppointmentTimeRange(startAt, endAt);

    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    if (!isOrgWideAdmin) {
      const assignedHqIds =
        await this.appointmentRepository.findAssignedHeadquarterIdsForStaff(
          user.sub,
          user.organizationId,
        );
      if (!assignedHqIds.includes(dto.idHeadquarter)) {
        throw new BadRequestException(
          'You do not have access to this headquarter',
        );
      }
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const [hqValid, clientValid, staffValid] = await Promise.all([
        this.appointmentRepository.headquarterBelongsToOrganization(
          dto.idHeadquarter,
          user.organizationId,
          manager,
        ),
        this.appointmentRepository.clientBelongsToOrganization(
          dto.idClient,
          user.organizationId,
          manager,
        ),
        this.appointmentRepository.staffBelongsToOrganization(
          dto.idStaff,
          user.organizationId,
          manager,
        ),
      ]);

      if (!hqValid) {
        throw new BadRequestException(
          'Headquarter does not belong to your organization',
        );
      }
      if (!clientValid) {
        throw new BadRequestException(
          'Client does not belong to your organization',
        );
      }
      if (!staffValid) {
        throw new BadRequestException(
          'Staff member does not belong to your organization',
        );
      }

      if (dto.rescheduledFromId) {
        const originalAppointment =
          await this.appointmentRepository.findByIdAndOrganization(
            dto.rescheduledFromId,
            user.organizationId,
            manager,
          );
        if (!originalAppointment) {
          throw new BadRequestException(
            'Referenced rescheduled appointment does not exist in your organization',
          );
        }
      }

      const [hasClosure, hasTimeOff] = await Promise.all([
        this.appointmentRepository.hasHeadquarterClosure(
          user.organizationId,
          dto.idHeadquarter,
          startAt,
          endAt,
          manager,
        ),
        this.appointmentRepository.hasStaffTimeOff(
          user.organizationId,
          dto.idStaff,
          startAt,
          endAt,
          manager,
        ),
      ]);

      if (hasClosure) {
        throw new ConflictException(
          'Headquarter is closed during the selected time slot',
        );
      }
      if (hasTimeOff) {
        throw new ConflictException(
          'Staff member has scheduled time off during the selected time slot',
        );
      }

      if (endAt !== null) {
        const hasOverlap =
          await this.appointmentRepository.hasOverlappingActiveAppointment(
            user.organizationId,
            dto.idStaff,
            startAt,
            endAt,
            undefined,
            manager,
          );
        if (hasOverlap) {
          throw new ConflictException(
            'Staff member already has an overlapping appointment in this time slot',
          );
        }
      }

      const serviceIds = dto.items.map((item) => item.idService);
      const catalogServices =
        await this.appointmentRepository.findServicesForSnapshot(
          user.organizationId,
          dto.idHeadquarter,
          serviceIds,
          manager,
        );

      const snapshots = resolveAppointmentItemSnapshots(
        dto.items,
        catalogServices,
      );

      const currency =
        await this.appointmentRepository.findOrganizationDefaultCurrency(
          user.organizationId,
          manager,
        );

      const aptRepo = manager.getRepository(AppointmentEntity);
      const createdApt = aptRepo.create({
        organizationId: user.organizationId,
        headquarterId: dto.idHeadquarter,
        clientId: dto.idClient,
        staffId: dto.idStaff,
        status: 'pending',
        source: dto.source ?? 'admin',
        startAt,
        endAt,
        currency,
        discountPercent: (dto.discountPercent ?? 0).toFixed(2),
        notes: dto.notes ?? null,
        cancellationReason: null,
        cancelledAt: null,
        rescheduledFromId: dto.rescheduledFromId ?? null,
        reminderSentAt: null,
        createdByStaffId: user.sub,
      });
      const savedApt = await aptRepo.save(createdApt);

      const itemRepo = manager.getRepository(AppointmentServiceEntity);
      const savedItems = await itemRepo.save(
        snapshots.map((snap) =>
          itemRepo.create({
            organizationId: user.organizationId,
            appointmentId: savedApt.id,
            serviceId: snap.serviceId,
            serviceName: snap.serviceName,
            quantity: snap.quantity,
            unitPrice: snap.unitPrice.toFixed(2),
            unitDurationMinutes: snap.unitDurationMinutes,
            discountPercent: snap.discountPercent.toFixed(2),
          }),
        ),
      );

      const [summaries, related] = await Promise.all([
        this.appointmentRepository.findSummariesByAppointmentIds(
          [savedApt.id],
          user.organizationId,
          manager,
        ),
        this.appointmentRepository.findRelatedEntitiesBatch(
          [savedApt],
          user.organizationId,
          manager,
        ),
      ]);

      return {
        appointment: savedApt,
        items: savedItems,
        summary: summaries.get(savedApt.id),
        related,
      };
    });

    const client = result.related.clientMap.get(result.appointment.clientId);
    this.logger.log(
      `Created appointment ${result.appointment.id} in organization ${user.organizationId}`,
    );

    return mapAppointmentToEnrichedDto({
      appointment: result.appointment,
      summary: result.summary,
      items: result.items,
      payments: [],
      headquarterName:
        result.related.headquarterMap.get(result.appointment.headquarterId) ??
        '',
      clientName: client?.name ?? '',
      clientPhone: client?.phone ?? '',
      staffName: result.related.staffMap.get(result.appointment.staffId) ?? '',
    });
  }
}
