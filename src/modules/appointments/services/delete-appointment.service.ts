import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';
import { PaymentRepository } from '../repositories/payment.repository.js';

@Injectable()
export class DeleteAppointmentService {
  private readonly logger = new Logger(DeleteAppointmentService.name);

  constructor(
    private readonly appointmentRepository: AppointmentRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  // Elimina una cita sin pagos registrados validando organización y acceso por sede (si tiene pagos lanza 400).
  async execute(user: JwtPayload, appointmentId: string): Promise<void> {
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

    const paymentsCount = await this.paymentRepository.countByAppointment(
      existing.id,
      user.organizationId,
    );

    if (paymentsCount > 0) {
      throw new BadRequestException(
        'Cannot delete an appointment with recorded payments; cancel it instead',
      );
    }

    await this.appointmentRepository.delete({
      id: existing.id,
      organizationId: user.organizationId,
    });

    this.logger.log(
      `Deleted appointment ${existing.id} in organization ${user.organizationId}`,
    );
  }
}
