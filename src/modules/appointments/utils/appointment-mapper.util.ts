import type {
  AppointmentEnrichedResponseDto,
  AppointmentItemResponseDto,
  PaymentResponseDto,
} from '../dtos/appointment-response.dto.js';
import type { AppointmentServiceEntity } from '../entities/appointment-service.entity.js';
import type { AppointmentEntity } from '../entities/appointment.entity.js';
import type { PaymentEntity } from '../entities/payment.entity.js';
import type { AppointmentSummaryRow } from '../repositories/appointment.repository.js';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// Mapea un ítem de servicio de una cita con su duración y total de línea al DTO en camelCase.
export function mapAppointmentItemToResponseDto(
  entity: AppointmentServiceEntity,
): AppointmentItemResponseDto {
  const unitPrice = round2(Number(entity.unitPrice));
  const discountPercent = round2(Number(entity.discountPercent));
  const lineDurationMinutes =
    entity.lineDurationMinutes ?? entity.unitDurationMinutes * entity.quantity;
  const lineTotal =
    entity.lineTotal !== undefined
      ? round2(Number(entity.lineTotal))
      : round2(unitPrice * entity.quantity * (1 - discountPercent / 100));

  return {
    id: entity.id,
    idService: entity.serviceId,
    serviceName: entity.serviceName,
    quantity: entity.quantity,
    unitPrice,
    unitDurationMinutes: entity.unitDurationMinutes,
    discountPercent,
    lineDurationMinutes,
    lineTotal,
  };
}

// Mapea un movimiento de pago o reembolso a PaymentResponseDto en camelCase.
export function mapPaymentToResponseDto(
  entity: PaymentEntity,
): PaymentResponseDto {
  return {
    id: entity.id,
    kind: entity.kind,
    method: entity.method,
    amount: round2(Number(entity.amount)),
    currency: entity.currency,
    reference: entity.reference,
    notes: entity.notes,
    paidAt: entity.paidAt.toISOString(),
    receivedByStaffId: entity.receivedByStaffId,
    createdAt: entity.createdAt.toISOString(),
  };
}

// Ensambla una cita enriquecida con totales de v_appointment_summaries, ítems, pagos y nombres relacionados.
export function mapAppointmentToEnrichedDto(params: {
  appointment: AppointmentEntity;
  summary?: AppointmentSummaryRow;
  items: readonly AppointmentServiceEntity[];
  payments: readonly PaymentEntity[];
  headquarterName: string;
  clientName: string;
  clientPhone: string;
  staffName: string;
}): AppointmentEnrichedResponseDto {
  const {
    appointment,
    summary,
    items,
    payments,
    headquarterName,
    clientName,
    clientPhone,
    staffName,
  } = params;

  const mappedItems = items.map(mapAppointmentItemToResponseDto);
  const mappedPayments = payments.map(mapPaymentToResponseDto);

  const fallbackDuration = mappedItems.reduce(
    (acc, item) => acc + item.lineDurationMinutes,
    0,
  );
  const fallbackSubtotal = round2(
    mappedItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
  );
  const fallbackItemsTotal = round2(
    mappedItems.reduce((acc, item) => acc + item.lineTotal, 0),
  );
  const discountPercent = round2(Number(appointment.discountPercent));
  const fallbackFinalPrice = round2(
    fallbackItemsTotal * (1 - discountPercent / 100),
  );

  const serviceName =
    mappedItems.length === 0
      ? ''
      : mappedItems.length === 1
        ? mappedItems[0].serviceName
        : `${mappedItems[0].serviceName} (+${String(mappedItems.length - 1)})`;

  return {
    id: appointment.id,
    idOrganization: appointment.organizationId,
    idHeadquarter: appointment.headquarterId,
    headquarterName,
    idClient: appointment.clientId,
    clientName,
    clientPhone,
    idStaff: appointment.staffId,
    staffName,
    serviceName,
    status: appointment.status,
    source: appointment.source,
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt ? appointment.endAt.toISOString() : null,
    currency: appointment.currency,
    durationMinutes: summary?.durationMinutes ?? fallbackDuration,
    subtotal: summary?.subtotal ?? fallbackSubtotal,
    discountPercent: summary?.discountPercent ?? discountPercent,
    finalPrice: summary?.finalPrice ?? fallbackFinalPrice,
    amountPaid: summary?.amountPaid ?? 0,
    paymentStatus: summary?.paymentStatus ?? 'pending',
    notes: appointment.notes,
    cancellationReason: appointment.cancellationReason,
    cancelledAt: appointment.cancelledAt
      ? appointment.cancelledAt.toISOString()
      : null,
    rescheduledFromId: appointment.rescheduledFromId,
    reminderSentAt: appointment.reminderSentAt
      ? appointment.reminderSentAt.toISOString()
      : null,
    items: mappedItems,
    payments: mappedPayments,
    createdAt: appointment.createdAt.toISOString(),
    updatedAt: appointment.updatedAt.toISOString(),
  };
}
