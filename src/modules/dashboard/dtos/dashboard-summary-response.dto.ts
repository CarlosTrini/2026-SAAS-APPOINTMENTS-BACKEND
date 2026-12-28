import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AppointmentStatus } from '@modules/appointments/entities/appointment.entity.js';
import type { PaymentStatus } from '@modules/appointments/entities/payment.entity.js';
import type { DashboardPreset } from './dashboard-summary-query.dto.js';

export class DashboardPeriodDto {
  @ApiProperty({ enum: ['today', 'week', 'month', 'year', 'custom'] })
  preset: DashboardPreset;

  @ApiProperty({ example: 'America/Mexico_City' })
  timezone: string;

  @ApiProperty({ example: '2026-04-01' })
  startDate: string;

  @ApiProperty({ example: '2026-04-30' })
  endDate: string;

  @ApiProperty({ example: '2026-03-02' })
  previousStartDate: string;

  @ApiProperty({ example: '2026-03-31' })
  previousEndDate: string;
}

export class DashboardKpisDto {
  @ApiProperty({ example: 45200 })
  netRevenue: number;

  @ApiProperty({ example: 38000 })
  previousNetRevenue: number;

  @ApiProperty({ example: 18.95 })
  revenueChangePercent: number;

  @ApiProperty({ example: 120 })
  totalAppointments: number;

  @ApiProperty({ example: 96 })
  completedAppointments: number;

  @ApiProperty({ example: 6 })
  noShowAppointments: number;

  @ApiProperty({ example: 80 })
  completionRate: number;

  @ApiProperty({ example: 5 })
  noShowRate: number;

  @ApiProperty({ example: 24 })
  newClients: number;

  @ApiProperty({ example: 8 })
  staffWorkingToday: number;
}

export class DashboardIncomeSummaryDto {
  @ApiProperty({ example: 'MXN' })
  currency: string;

  @ApiProperty({ example: 3200 })
  today: number;

  @ApiProperty({ example: 14800 })
  week: number;

  @ApiProperty({ example: 45200 })
  month: number;

  @ApiProperty({ example: 182400 })
  year: number;
}

export class AppointmentsByDayPointDto {
  @ApiProperty({ example: '2026-04-20' })
  date: string;

  @ApiProperty({ example: 12 })
  total: number;

  @ApiProperty({ example: 9 })
  completed: number;

  @ApiProperty({ example: 1 })
  cancelled: number;

  @ApiProperty({ example: 1 })
  noShow: number;
}

export class RevenueByDayPointDto {
  @ApiProperty({ example: '2026-04-20' })
  date: string;

  @ApiProperty({ example: 4200 })
  netAmount: number;

  @ApiProperty({ example: 8 })
  paymentsCount: number;

  @ApiProperty({ example: 0 })
  refundsCount: number;
}

export class TopServiceItemDto {
  @ApiProperty({ format: 'uuid' })
  idService: string;

  @ApiProperty({ example: 'Limpieza Dental' })
  serviceName: string;

  @ApiProperty({ example: 34 })
  bookingsCount: number;

  @ApiProperty({ example: 28900 })
  totalRevenue: number;
}

export class HeadquarterComparisonItemDto {
  @ApiProperty({ format: 'uuid' })
  idHeadquarter: string;

  @ApiProperty({ example: 'Sede Matriz Polanco' })
  headquarterName: string;

  @ApiProperty({ example: 64 })
  totalAppointments: number;

  @ApiProperty({ example: 26500 })
  netRevenue: number;
}

export class DashboardChartsDto {
  @ApiProperty({ type: [AppointmentsByDayPointDto] })
  appointmentsByDay: AppointmentsByDayPointDto[];

  @ApiProperty({ type: [RevenueByDayPointDto] })
  revenueByDay: RevenueByDayPointDto[];

  @ApiProperty({ type: [TopServiceItemDto] })
  topServices: TopServiceItemDto[];

  @ApiProperty({ type: [HeadquarterComparisonItemDto] })
  headquarterComparison: HeadquarterComparisonItemDto[];
}

export class UpcomingAppointmentItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  idHeadquarter: string;

  @ApiProperty()
  headquarterName: string;

  @ApiProperty()
  clientName: string;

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

  @ApiProperty({ format: 'date-time' })
  startAt: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  endAt: string | null;

  @ApiProperty()
  finalPrice: number;

  @ApiProperty({ enum: ['pending', 'partial', 'paid', 'refunded'] })
  paymentStatus: PaymentStatus;
}

export class DashboardSummaryResponseDto {
  @ApiProperty({ type: DashboardPeriodDto })
  period: DashboardPeriodDto;

  @ApiProperty({ type: DashboardKpisDto })
  kpis: DashboardKpisDto;

  @ApiProperty({ type: DashboardIncomeSummaryDto })
  incomeSummary: DashboardIncomeSummaryDto;

  @ApiProperty({ type: DashboardChartsDto })
  charts: DashboardChartsDto;

  @ApiProperty({ type: [UpcomingAppointmentItemDto] })
  upcomingAppointments: UpcomingAppointmentItemDto[];
}
