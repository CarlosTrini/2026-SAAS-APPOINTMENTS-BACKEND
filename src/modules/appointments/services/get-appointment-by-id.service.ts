import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { AppointmentEnrichedResponseDto } from '../dtos/appointment-response.dto.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';
import { PaymentRepository } from '../repositories/payment.repository.js';
import { mapAppointmentToEnrichedDto } from '../utils/appointment-mapper.util.js';

@Injectable()
export class GetAppointmentByIdService {
  private readonly logger = new Logger(GetAppointmentByIdService.name);

  constructor(
    private readonly appointmentRepository: AppointmentRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  // Obtiene el detalle enriquecido de una cita validando organización y acceso a sede para roles no-admin.
  async execute(
    user: JwtPayload,
    appointmentId: string,
  ): Promise<AppointmentEnrichedResponseDto> {
    const appointment =
      await this.appointmentRepository.findByIdAndOrganization(
        appointmentId,
        user.organizationId,
      );

    if (!appointment) {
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
      if (!assignedHqIds.includes(appointment.headquarterId)) {
        throw new NotFoundException('Appointment not found');
      }
    }

    const [summaries, items, payments, related] = await Promise.all([
      this.appointmentRepository.findSummariesByAppointmentIds(
        [appointment.id],
        user.organizationId,
      ),
      this.appointmentRepository.findItemsByAppointmentIds(
        [appointment.id],
        user.organizationId,
      ),
      this.paymentRepository.findByAppointmentIds(
        [appointment.id],
        user.organizationId,
      ),
      this.appointmentRepository.findRelatedEntitiesBatch(
        [appointment],
        user.organizationId,
      ),
    ]);

    const client = related.clientMap.get(appointment.clientId);
    this.logger.debug(`Loaded appointment detail ${appointment.id}`);

    return mapAppointmentToEnrichedDto({
      appointment,
      summary: summaries.get(appointment.id),
      items,
      payments,
      headquarterName:
        related.headquarterMap.get(appointment.headquarterId) ?? '',
      clientName: client?.name ?? '',
      clientPhone: client?.phone ?? '',
      staffName: related.staffMap.get(appointment.staffId) ?? '',
    });
  }
}
