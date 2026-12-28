import { Injectable, Logger } from '@nestjs/common';
import type { ResponseDataPaginated } from '@common/dtos/paginated-response.dto.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { buildPaginatedResponse } from '@common/utils/pagination.util.js';
import type { AppointmentEnrichedResponseDto } from '../dtos/appointment-response.dto.js';
import type { AppointmentsQueryDto } from '../dtos/appointments-query.dto.js';
import type { AppointmentServiceEntity } from '../entities/appointment-service.entity.js';
import type { PaymentEntity } from '../entities/payment.entity.js';
import { AppointmentRepository } from '../repositories/appointment.repository.js';
import { PaymentRepository } from '../repositories/payment.repository.js';
import { mapAppointmentToEnrichedDto } from '../utils/appointment-mapper.util.js';

@Injectable()
export class GetAppointmentsService {
  private readonly logger = new Logger(GetAppointmentsService.name);

  constructor(
    private readonly appointmentRepository: AppointmentRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  // Lista citas paginadas enriquecidas en batch con v_appointment_summaries, ítems, pagos y nombres relacionados.
  async execute(
    user: JwtPayload,
    query: AppointmentsQueryDto,
  ): Promise<ResponseDataPaginated<AppointmentEnrichedResponseDto>> {
    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    let allowedHeadquarterIds: string[] | undefined;
    if (!isOrgWideAdmin) {
      allowedHeadquarterIds =
        await this.appointmentRepository.findAssignedHeadquarterIdsForStaff(
          user.sub,
          user.organizationId,
        );

      if (
        query.idHeadquarter &&
        !allowedHeadquarterIds.includes(query.idHeadquarter)
      ) {
        return buildPaginatedResponse([], 0, query.page, query.limit);
      }
    }

    const [appointments, totalDocs] =
      await this.appointmentRepository.findPaginatedByOrganization({
        organizationId: user.organizationId,
        page: query.page,
        limit: query.limit,
        idHeadquarter: query.idHeadquarter,
        idStaff: query.idStaff,
        idClient: query.idClient,
        status: query.status,
        startDate: query.startDate ? new Date(query.startDate) : undefined,
        endDate: query.endDate ? new Date(query.endDate) : undefined,
        search: query.search,
        allowedHeadquarterIds,
      });

    if (appointments.length === 0) {
      return buildPaginatedResponse([], totalDocs, query.page, query.limit);
    }

    const appointmentIds = appointments.map((a) => a.id);
    const [summaries, items, payments, related] = await Promise.all([
      this.appointmentRepository.findSummariesByAppointmentIds(
        appointmentIds,
        user.organizationId,
      ),
      this.appointmentRepository.findItemsByAppointmentIds(
        appointmentIds,
        user.organizationId,
      ),
      this.paymentRepository.findByAppointmentIds(
        appointmentIds,
        user.organizationId,
      ),
      this.appointmentRepository.findRelatedEntitiesBatch(
        appointments,
        user.organizationId,
      ),
    ]);

    const itemsByApt = new Map<string, AppointmentServiceEntity[]>();
    for (const item of items) {
      const list = itemsByApt.get(item.appointmentId) ?? [];
      list.push(item);
      itemsByApt.set(item.appointmentId, list);
    }

    const paymentsByApt = new Map<string, PaymentEntity[]>();
    for (const payment of payments) {
      const list = paymentsByApt.get(payment.appointmentId) ?? [];
      list.push(payment);
      paymentsByApt.set(payment.appointmentId, list);
    }

    const docs = appointments.map((appointment) => {
      const client = related.clientMap.get(appointment.clientId);
      return mapAppointmentToEnrichedDto({
        appointment,
        summary: summaries.get(appointment.id),
        items: itemsByApt.get(appointment.id) ?? [],
        payments: paymentsByApt.get(appointment.id) ?? [],
        headquarterName:
          related.headquarterMap.get(appointment.headquarterId) ?? '',
        clientName: client?.name ?? '',
        clientPhone: client?.phone ?? '',
        staffName: related.staffMap.get(appointment.staffId) ?? '',
      });
    });

    this.logger.debug(
      `Listed ${String(docs.length)}/${String(totalDocs)} appointments for org ${user.organizationId}`,
    );

    return buildPaginatedResponse(docs, totalDocs, query.page, query.limit);
  }
}
