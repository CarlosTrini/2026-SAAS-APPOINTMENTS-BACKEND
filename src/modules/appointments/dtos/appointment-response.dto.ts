import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  AppointmentSource,
  AppointmentStatus,
} from '../entities/appointment.entity.js';
import type {
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
} from '../entities/payment.entity.js';

export class AppointmentItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idService: string;

  @ApiProperty()
  serviceName: string;

  @ApiProperty()
  quantity: number;

  @ApiProperty()
  unitPrice: number;

  @ApiProperty()
  unitDurationMinutes: number;

  @ApiProperty()
  discountPercent: number;

  @ApiProperty()
  lineDurationMinutes: number;

  @ApiProperty()
  lineTotal: number;
}

export class PaymentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: ['payment', 'refund'] })
  kind: PaymentKind;

  @ApiProperty({ enum: ['cash', 'card', 'transfer', 'other'] })
  method: PaymentMethod;

  @ApiProperty()
  amount: number;

  @ApiProperty()
  currency: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  reference: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({ format: 'date-time' })
  paidAt: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  receivedByStaffId: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class AppointmentEnrichedResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idOrganization: string;

  @ApiProperty({ format: 'uuid' })
  idHeadquarter: string;

  @ApiProperty()
  headquarterName: string;

  @ApiProperty({ format: 'uuid' })
  idClient: string;

  @ApiProperty()
  clientName: string;

  @ApiProperty()
  clientPhone: string;

  @ApiProperty({ format: 'uuid' })
  idStaff: string;

  @ApiProperty()
  staffName: string;

  @ApiProperty()
  serviceName: string;

  @ApiProperty({
    enum: [
      'pending',
      'confirmed',
      'in_progress',
      'completed',
      'cancelled',
      'no_show',
      'rescheduled',
    ],
  })
  status: AppointmentStatus;

  @ApiProperty({ enum: ['admin', 'web', 'whatsapp', 'phone', 'walk_in'] })
  source: AppointmentSource;

  @ApiProperty({ format: 'date-time' })
  startAt: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  endAt: string | null;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  durationMinutes: number;

  @ApiProperty()
  subtotal: number;

  @ApiProperty()
  discountPercent: number;

  @ApiProperty()
  finalPrice: number;

  @ApiProperty()
  amountPaid: number;

  @ApiProperty({ enum: ['pending', 'partial', 'paid', 'refunded'] })
  paymentStatus: PaymentStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  cancellationReason: string | null;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  cancelledAt: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  rescheduledFromId: string | null;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  reminderSentAt: string | null;

  @ApiProperty({ type: [AppointmentItemResponseDto] })
  items: AppointmentItemResponseDto[];

  @ApiProperty({ type: [PaymentResponseDto] })
  payments: PaymentResponseDto[];

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class AppointmentMetricsByStatusDto {
  @ApiProperty()
  pending: number;

  @ApiProperty()
  confirmed: number;

  @ApiProperty()
  in_progress: number;

  @ApiProperty()
  completed: number;

  @ApiProperty()
  cancelled: number;

  @ApiProperty()
  no_show: number;

  @ApiProperty()
  rescheduled: number;
}

export class AppointmentMetricsResponseDto {
  @ApiProperty()
  total: number;

  @ApiProperty({ type: AppointmentMetricsByStatusDto })
  byStatus: AppointmentMetricsByStatusDto;

  @ApiProperty()
  completedRate: number;

  @ApiProperty()
  noShowRate: number;

  @ApiProperty()
  totalRevenue: number;

  @ApiProperty()
  pendingBalance: number;
}
