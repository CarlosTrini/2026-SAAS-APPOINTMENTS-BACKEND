import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { AppointmentEnrichedResponseDto } from '../dtos/appointment-response.dto.js';
import type { UpdateAppointmentDto } from '../dtos/update-appointment.dto.js';
import { AppointmentServiceEntity } from '../entities/appointment-service.entity.js';
import { AppointmentEntity } from '../entities/appointment.entity.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';
import { PaymentRepository } from '../repositories/payment.repository.js';
import {
  resolveAppointmentItemSnapshots,
  validateAppointmentTimeRange,
} from '../utils/appointment-calculator.util.js';
import { mapAppointmentToEnrichedDto } from '../utils/appointment-mapper.util.js';

@Injectable()
export class UpdateAppointmentService {
  private readonly logger = new Logger(UpdateAppointmentService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly appointmentRepository: AppointmentRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  // Re-valida disponibilidad y acceso a sede antes de actualizar horario, staff o ítems de una cita en transacción.
  async execute(
    user: JwtPayload,
    appointmentId: string,
    dto: UpdateAppointmentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    const result = await this.dataSource.transaction(async (manager) => {
      const existing =
        await this.appointmentRepository.findByIdAndOrganization(
          appointmentId,
          user.organizationId,
          manager,
        );

      if (!existing) {
        throw new NotFoundException('Cita no encontrada');
      }

      const isOrgWideAdmin =
        user.role === 'owner' || user.role === 'administrator';

      if (!isOrgWideAdmin) {
        const assignedHqIds =
          await this.appointmentRepository.findAssignedHeadquarterIdsForStaff(
            user.sub,
            user.organizationId,
            manager,
          );
        if (!assignedHqIds.includes(existing.headquarterId)) {
          throw new NotFoundException('Cita no encontrada');
        }
      }

      const nextStaffId = dto.idStaff ?? existing.staffId;
      const nextStartAt =
        dto.startAt !== undefined ? new Date(dto.startAt) : existing.startAt;
      const nextEndAt =
        dto.endAt !== undefined
          ? dto.endAt !== null
            ? new Date(dto.endAt)
            : null
          : existing.endAt;

      validateAppointmentTimeRange(nextStartAt, nextEndAt);

      if (dto.idStaff !== undefined && dto.idStaff !== existing.staffId) {
        const staffValid =
          await this.appointmentRepository.staffBelongsToOrganization(
            dto.idStaff,
            user.organizationId,
            manager,
          );
        if (!staffValid) {
          throw new BadRequestException(
            'El colaborador no pertenece a tu organización',
          );
        }
      }

      const scheduleChanged =
        dto.startAt !== undefined ||
        dto.endAt !== undefined ||
        dto.idStaff !== undefined;

      if (scheduleChanged) {
        const [hasClosure, hasTimeOff] = await Promise.all([
          this.appointmentRepository.hasHeadquarterClosure(
            user.organizationId,
            existing.headquarterId,
            nextStartAt,
            nextEndAt,
            manager,
          ),
          this.appointmentRepository.hasStaffTimeOff(
            user.organizationId,
            nextStaffId,
            nextStartAt,
            nextEndAt,
            manager,
          ),
        ]);

        if (hasClosure) {
          throw new ConflictException(
            'La sede se encuentra cerrada en el horario seleccionado',
          );
        }
        if (hasTimeOff) {
          throw new ConflictException(
            'El colaborador tiene una ausencia programada en el horario seleccionado',
          );
        }

        if (nextEndAt !== null) {
          const hasOverlap =
            await this.appointmentRepository.hasOverlappingActiveAppointment(
              user.organizationId,
              nextStaffId,
              nextStartAt,
              nextEndAt,
              existing.id,
              manager,
            );
          if (hasOverlap) {
            throw new ConflictException(
              'El colaborador ya tiene otra cita empalmada en el horario seleccionado',
            );
          }
        }
      }

      const aptRepo = manager.getRepository(AppointmentEntity);
      const merged = aptRepo.merge(existing, {
        staffId: nextStaffId,
        startAt: nextStartAt,
        endAt: nextEndAt,
        ...(dto.discountPercent !== undefined && {
          discountPercent: dto.discountPercent.toFixed(2),
        }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      });
      const savedApt = await aptRepo.save(merged);

      let finalItems: AppointmentServiceEntity[];
      if (dto.items !== undefined) {
        const serviceIds = dto.items.map((item) => item.idService);
        const catalogServices =
          await this.appointmentRepository.findServicesForSnapshot(
            user.organizationId,
            existing.headquarterId,
            serviceIds,
            manager,
          );

        const snapshots = resolveAppointmentItemSnapshots(
          dto.items,
          catalogServices,
        );

        const itemRepo = manager.getRepository(AppointmentServiceEntity);
        await itemRepo.delete({
          organizationId: user.organizationId,
          appointmentId: savedApt.id,
        });

        finalItems = await itemRepo.save(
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
      } else {
        finalItems = await this.appointmentRepository.findItemsByAppointmentIds(
          [savedApt.id],
          user.organizationId,
          manager,
        );
      }

      const [summaries, payments, related] = await Promise.all([
        this.appointmentRepository.findSummariesByAppointmentIds(
          [savedApt.id],
          user.organizationId,
          manager,
        ),
        this.paymentRepository.findByAppointmentIds(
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
        items: finalItems,
        payments,
        summary: summaries.get(savedApt.id),
        related,
      };
    });

    const client = result.related.clientMap.get(result.appointment.clientId);
    this.logger.log(
      `Updated appointment ${result.appointment.id} in organization ${user.organizationId}`,
    );

    return mapAppointmentToEnrichedDto({
      appointment: result.appointment,
      summary: result.summary,
      items: result.items,
      payments: result.payments,
      headquarterName:
        result.related.headquarterMap.get(result.appointment.headquarterId) ??
        '',
      clientName: client?.name ?? '',
      clientPhone: client?.phone ?? '',
      staffName: result.related.staffMap.get(result.appointment.staffId) ?? '',
    });
  }
}
