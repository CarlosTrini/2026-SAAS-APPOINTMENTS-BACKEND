import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { AppointmentEnrichedResponseDto } from '../dtos/appointment-response.dto.js';
import type { UpdateAppointmentStatusDto } from '../dtos/update-appointment-status.dto.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';
import { PaymentRepository } from '../repositories/payment.repository.js';
import { mapAppointmentToEnrichedDto } from '../utils/appointment-mapper.util.js';

@Injectable()
export class UpdateAppointmentStatusService {
  private readonly logger = new Logger(UpdateAppointmentStatusService.name);

  constructor(
    private readonly appointmentRepository: AppointmentRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  // Actualiza el estado operativo de una cita respetando el acceso por sede y el constraint chk_appointments_cancel.
  async execute(
    user: JwtPayload,
    appointmentId: string,
    dto: UpdateAppointmentStatusDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    const existing = await this.appointmentRepository.findByIdAndOrganization(
      appointmentId,
      user.organizationId,
    );

    if (!existing) {
      throw new NotFoundException('Appointment not found');
    }

    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    if (!isOrgWideAdmin) {
      const assignedHqIds =
        await this.appointmentRepository.findAssignedHeadquarterIdsForStaff(
          user.sub,
          user.organizationId,
        );
      if (!assignedHqIds.includes(existing.headquarterId)) {
        throw new NotFoundException('Appointment not found');
      }
    }

    existing.status = dto.status;
    if (dto.status === 'cancelled') {
      existing.cancelledAt = new Date();
      existing.cancellationReason = dto.cancellationReason ?? null;
    } else {
      existing.cancelledAt = null;
      existing.cancellationReason = null;
    }

    const saved = await this.appointmentRepository.save(existing);

    const [summaries, items, payments, related] = await Promise.all([
      this.appointmentRepository.findSummariesByAppointmentIds(
        [saved.id],
        user.organizationId,
      ),
      this.appointmentRepository.findItemsByAppointmentIds(
        [saved.id],
        user.organizationId,
      ),
      this.paymentRepository.findByAppointmentIds(
        [saved.id],
        user.organizationId,
      ),
      this.appointmentRepository.findRelatedEntitiesBatch(
        [saved],
        user.organizationId,
      ),
    ]);

    const client = related.clientMap.get(saved.clientId);
    this.logger.log(
      `Updated appointment ${saved.id} status to ${saved.status}`,
    );

    return mapAppointmentToEnrichedDto({
      appointment: saved,
      summary: summaries.get(saved.id),
      items,
      payments,
      headquarterName: related.headquarterMap.get(saved.headquarterId) ?? '',
      clientName: client?.name ?? '',
      clientPhone: client?.phone ?? '',
      staffName: related.staffMap.get(saved.staffId) ?? '',
    });
  }
}
