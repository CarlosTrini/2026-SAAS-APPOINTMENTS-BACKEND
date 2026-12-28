import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { AppointmentEnrichedResponseDto } from '../dtos/appointment-response.dto.js';
import type { CreatePaymentDto } from '../dtos/create-payment.dto.js';
import { PaymentEntity } from '../entities/payment.entity.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';
import { PaymentRepository } from '../repositories/payment.repository.js';
import { mapAppointmentToEnrichedDto } from '../utils/appointment-mapper.util.js';

@Injectable()
export class RecordAppointmentPaymentService {
  private readonly logger = new Logger(RecordAppointmentPaymentService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly appointmentRepository: AppointmentRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  // Registra un pago o reembolso (validando monto <= pagado neto) en transacción y retorna la cita recalculada.
  async execute(
    user: JwtPayload,
    appointmentId: string,
    dto: CreatePaymentDto,
  ): Promise<AppointmentEnrichedResponseDto> {
    if (!Number.isFinite(dto.amount) || dto.amount <= 0) {
      throw new BadRequestException(
        'El monto del pago debe ser mayor a 0',
      );
    }

    const kind = dto.kind ?? 'payment';
    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();

    if (Number.isNaN(paidAt.getTime())) {
      throw new BadRequestException('Fecha de pago (paidAt) inválida');
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const appointment =
        await this.appointmentRepository.findByIdAndOrganization(
          appointmentId,
          user.organizationId,
          manager,
        );

      if (!appointment) {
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
        if (!assignedHqIds.includes(appointment.headquarterId)) {
          throw new NotFoundException('Cita no encontrada');
        }
      }

      if (kind === 'refund') {
        const netPaid = await this.paymentRepository.getNetAmountPaid(
          appointment.id,
          user.organizationId,
          manager,
        );
        if (dto.amount > netPaid) {
          throw new BadRequestException(
            'El monto del reembolso no puede superar el monto neto pagado de la cita',
          );
        }
      }

      const payRepo = manager.getRepository(PaymentEntity);
      await payRepo.save(
        payRepo.create({
          organizationId: user.organizationId,
          appointmentId: appointment.id,
          kind,
          method: dto.method,
          amount: dto.amount.toFixed(2),
          currency: appointment.currency,
          reference: dto.reference ?? null,
          notes: dto.notes ?? null,
          paidAt,
          receivedByStaffId: user.sub,
        }),
      );

      const [summaries, items, payments, related] = await Promise.all([
        this.appointmentRepository.findSummariesByAppointmentIds(
          [appointment.id],
          user.organizationId,
          manager,
        ),
        this.appointmentRepository.findItemsByAppointmentIds(
          [appointment.id],
          user.organizationId,
          manager,
        ),
        this.paymentRepository.findByAppointmentIds(
          [appointment.id],
          user.organizationId,
          manager,
        ),
        this.appointmentRepository.findRelatedEntitiesBatch(
          [appointment],
          user.organizationId,
          manager,
        ),
      ]);

      return {
        appointment,
        items,
        payments,
        summary: summaries.get(appointment.id),
        related,
      };
    });

    const client = result.related.clientMap.get(result.appointment.clientId);
    this.logger.log(
      `Recorded ${kind} of ${String(dto.amount)} for appointment ${appointmentId}`,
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
