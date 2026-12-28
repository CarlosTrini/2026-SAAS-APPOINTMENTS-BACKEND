import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, Repository } from 'typeorm';
import type { RoleSystem } from '@common/constants/permissions.constant.js';
import {
  AppointmentEntity,
  type AppointmentStatus,
} from '@modules/appointments/entities/appointment.entity.js';
import type { PaymentStatus } from '@modules/appointments/entities/payment.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import type {
  AppointmentsByDayPointDto,
  HeadquarterComparisonItemDto,
  RevenueByDayPointDto,
  TopServiceItemDto,
  UpcomingAppointmentItemDto,
} from '../dtos/dashboard-summary-response.dto.js';
import type { DateDayRange } from '../utils/dashboard-date.util.js';

export interface AccessibleHeadquarterInfo {
  id: string;
  name: string;
  timezone: string;
}

export interface OrganizationDashboardContext {
  defaultCurrency: string;
  defaultTimezone: string;
  headquarters: AccessibleHeadquarterInfo[];
}

export interface AppointmentsKpiAndSeriesResult {
  totalAppointments: number;
  completedAppointments: number;
  noShowAppointments: number;
  appointmentsByDay: AppointmentsByDayPointDto[];
}

export interface StaffWorkingTodayIdsResult {
  scheduledStaffIds: string[];
  timeOffStaffIds: string[];
}

interface RawHeadquarterRow {
  id: string;
  name: string;
  timezone: string;
}

interface RawAmountRow {
  total: string | number | null;
}

interface RawRevenueByDayRow {
  revenueDay: string | Date;
  netAmount: string | number;
  paymentsCount: string | number;
  refundsCount: string | number;
}

interface RawAppointmentsByDayRow {
  day: string | Date;
  total: string | number;
  completed: string | number;
  cancelled: string | number;
  noShow: string | number;
}

interface RawTopServiceRow {
  idService: string;
  serviceName: string;
  bookingsCount: string | number;
  totalRevenue: string | number;
}

interface RawHqComparisonRow {
  idHeadquarter: string;
  headquarterName: string;
  totalAppointments: string | number;
  netRevenue: string | number;
}

interface RawStaffIdRow {
  staffId: string;
}

interface RawUpcomingRow {
  id: string;
  idHeadquarter: string;
  headquarterName: string;
  clientName: string;
  staffName: string;
  serviceName: string | null;
  status: AppointmentStatus;
  startAt: Date | string;
  endAt: Date | string | null;
  finalPrice: string | number;
  paymentStatus: PaymentStatus;
}

function formatDayValue(value: string | Date): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class DashboardRepository extends Repository<AppointmentEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(AppointmentEntity, dataSource.createEntityManager());
  }

  async getOrganizationAndAccessibleHeadquarters(
    organizationId: string,
    staffId: string,
    role: RoleSystem,
  ): Promise<OrganizationDashboardContext> {
    const org = await this.dataSource
      .getRepository(OrganizationEntity)
      .findOne({
        select: { id: true, defaultCurrency: true, defaultTimezone: true },
        where: { id: organizationId, deletedAt: IsNull() },
      });

    let headquarters: AccessibleHeadquarterInfo[];
    if (role === 'owner' || role === 'administrator') {
      const hqs = await this.dataSource
        .getRepository(HeadquarterEntity)
        .find({
          select: { id: true, name: true, timezone: true },
          where: { organizationId, deletedAt: IsNull() },
          order: { isMain: 'DESC', name: 'ASC' },
        });
      headquarters = hqs.map((hq) => ({
        id: hq.id,
        name: hq.name,
        timezone: hq.timezone,
      }));
    } else {
      const rows: RawHeadquarterRow[] = await this.dataSource.query(
        `SELECT h.id, h.name, h.timezone
         FROM staff_headquarters sh
         INNER JOIN headquarters h
           ON h.id = sh.headquarter_id
          AND h.organization_id = sh.organization_id
          AND h.deleted_at IS NULL
         WHERE sh.organization_id = ?
           AND sh.staff_id = ?
         ORDER BY h.is_main DESC, h.name ASC`,
        [organizationId, staffId],
      );
      headquarters = rows;
    }

    return {
      defaultCurrency: org?.defaultCurrency ?? 'MXN',
      defaultTimezone: org?.defaultTimezone ?? 'America/Mexico_City',
      headquarters,
    };
  }

  async getRevenueInDayRange(
    organizationId: string,
    headquarterIds: string[],
    startDay: string,
    endDay: string,
  ): Promise<number> {
    if (headquarterIds.length === 0) {
      return 0;
    }

    const placeholders = headquarterIds.map(() => '?').join(', ');
    const rows: RawAmountRow[] = await this.dataSource.query(
      `SELECT COALESCE(SUM(net_amount), 0) AS total
       FROM v_revenue_by_day
       WHERE organization_id = ?
         AND headquarter_id IN (${placeholders})
         AND revenue_day BETWEEN ? AND ?`,
      [organizationId, ...headquarterIds, startDay, endDay],
    );

    return round2(Number(rows[0]?.total ?? 0));
  }

  async getIncomeSummary(
    organizationId: string,
    headquarterIds: string[],
    ranges: {
      today: DateDayRange;
      week: DateDayRange;
      month: DateDayRange;
      year: DateDayRange;
    },
  ): Promise<{ today: number; week: number; month: number; year: number }> {
    const [today, week, month, year] = await Promise.all([
      this.getRevenueInDayRange(
        organizationId,
        headquarterIds,
        ranges.today.startDate,
        ranges.today.endDate,
      ),
      this.getRevenueInDayRange(
        organizationId,
        headquarterIds,
        ranges.week.startDate,
        ranges.week.endDate,
      ),
      this.getRevenueInDayRange(
        organizationId,
        headquarterIds,
        ranges.month.startDate,
        ranges.month.endDate,
      ),
      this.getRevenueInDayRange(
        organizationId,
        headquarterIds,
        ranges.year.startDate,
        ranges.year.endDate,
      ),
    ]);

    return { today, week, month, year };
  }

  async getRevenueByDaySeries(
    organizationId: string,
    headquarterIds: string[],
    startDay: string,
    endDay: string,
  ): Promise<RevenueByDayPointDto[]> {
    if (headquarterIds.length === 0) {
      return [];
    }

    const placeholders = headquarterIds.map(() => '?').join(', ');
    const rows: RawRevenueByDayRow[] = await this.dataSource.query(
      `SELECT revenue_day AS revenueDay,
              SUM(net_amount) AS netAmount,
              SUM(payments_count) AS paymentsCount,
              SUM(refunds_count) AS refundsCount
       FROM v_revenue_by_day
       WHERE organization_id = ?
         AND headquarter_id IN (${placeholders})
         AND revenue_day BETWEEN ? AND ?
       GROUP BY revenue_day
       ORDER BY revenue_day ASC`,
      [organizationId, ...headquarterIds, startDay, endDay],
    );

    return rows.map((row) => ({
      date: formatDayValue(row.revenueDay),
      netAmount: round2(Number(row.netAmount ?? 0)),
      paymentsCount: Number(row.paymentsCount ?? 0),
      refundsCount: Number(row.refundsCount ?? 0),
    }));
  }

  async getAppointmentsKpiAndSeries(
    organizationId: string,
    headquarterIds: string[],
    startUtc: Date,
    endUtc: Date,
  ): Promise<AppointmentsKpiAndSeriesResult> {
    if (headquarterIds.length === 0) {
      return {
        totalAppointments: 0,
        completedAppointments: 0,
        noShowAppointments: 0,
        appointmentsByDay: [],
      };
    }

    const placeholders = headquarterIds.map(() => '?').join(', ');
    const rows: RawAppointmentsByDayRow[] = await this.dataSource.query(
      `SELECT DATE(start_at) AS day,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
              SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END) AS noShow
       FROM appointments
       WHERE organization_id = ?
         AND headquarter_id IN (${placeholders})
         AND start_at BETWEEN ? AND ?
       GROUP BY DATE(start_at)
       ORDER BY DATE(start_at) ASC`,
      [organizationId, ...headquarterIds, startUtc, endUtc],
    );

    let totalAppointments = 0;
    let completedAppointments = 0;
    let noShowAppointments = 0;

    const appointmentsByDay: AppointmentsByDayPointDto[] = rows.map((row) => {
      const total = Number(row.total ?? 0);
      const completed = Number(row.completed ?? 0);
      const cancelled = Number(row.cancelled ?? 0);
      const noShow = Number(row.noShow ?? 0);

      totalAppointments += total;
      completedAppointments += completed;
      noShowAppointments += noShow;

      return {
        date: formatDayValue(row.day),
        total,
        completed,
        cancelled,
        noShow,
      };
    });

    return {
      totalAppointments,
      completedAppointments,
      noShowAppointments,
      appointmentsByDay,
    };
  }

  async getTopServices(
    organizationId: string,
    headquarterIds: string[],
    startUtc: Date,
    endUtc: Date,
    limit = 5,
  ): Promise<TopServiceItemDto[]> {
    if (headquarterIds.length === 0) {
      return [];
    }

    const placeholders = headquarterIds.map(() => '?').join(', ');
    const rows: RawTopServiceRow[] = await this.dataSource.query(
      `SELECT aps.service_id AS idService,
              MAX(aps.service_name) AS serviceName,
              SUM(aps.quantity) AS bookingsCount,
              SUM(aps.line_total) AS totalRevenue
       FROM appointment_services aps
       INNER JOIN appointments a
         ON a.id = aps.appointment_id
        AND a.organization_id = aps.organization_id
       WHERE aps.organization_id = ?
         AND a.headquarter_id IN (${placeholders})
         AND a.status NOT IN ('cancelled', 'no_show')
         AND a.start_at BETWEEN ? AND ?
       GROUP BY aps.service_id
       ORDER BY bookingsCount DESC, totalRevenue DESC
       LIMIT ?`,
      [organizationId, ...headquarterIds, startUtc, endUtc, limit],
    );

    return rows.map((row) => ({
      idService: row.idService,
      serviceName: row.serviceName,
      bookingsCount: Number(row.bookingsCount ?? 0),
      totalRevenue: round2(Number(row.totalRevenue ?? 0)),
    }));
  }

  async getHeadquarterComparison(
    organizationId: string,
    headquarterIds: string[],
    startDay: string,
    endDay: string,
    startUtc: Date,
    endUtc: Date,
  ): Promise<HeadquarterComparisonItemDto[]> {
    if (headquarterIds.length <= 1) {
      return [];
    }

    const placeholders = headquarterIds.map(() => '?').join(', ');
    const rows: RawHqComparisonRow[] = await this.dataSource.query(
      `SELECT h.id AS idHeadquarter,
              h.name AS headquarterName,
              COALESCE(a_agg.totalAppointments, 0) AS totalAppointments,
              COALESCE(r_agg.netRevenue, 0) AS netRevenue
       FROM headquarters h
       LEFT JOIN (
           SELECT headquarter_id, COUNT(*) AS totalAppointments
           FROM appointments
           WHERE organization_id = ?
             AND headquarter_id IN (${placeholders})
             AND start_at BETWEEN ? AND ?
           GROUP BY headquarter_id
       ) a_agg ON a_agg.headquarter_id = h.id
       LEFT JOIN (
           SELECT headquarter_id, SUM(net_amount) AS netRevenue
           FROM v_revenue_by_day
           WHERE organization_id = ?
             AND headquarter_id IN (${placeholders})
             AND revenue_day BETWEEN ? AND ?
           GROUP BY headquarter_id
       ) r_agg ON r_agg.headquarter_id = h.id
       WHERE h.organization_id = ?
         AND h.id IN (${placeholders})
         AND h.deleted_at IS NULL
       ORDER BY netRevenue DESC, totalAppointments DESC`,
      [
        organizationId,
        ...headquarterIds,
        startUtc,
        endUtc,
        organizationId,
        ...headquarterIds,
        startDay,
        endDay,
        organizationId,
        ...headquarterIds,
      ],
    );

    return rows.map((row) => ({
      idHeadquarter: row.idHeadquarter,
      headquarterName: row.headquarterName,
      totalAppointments: Number(row.totalAppointments ?? 0),
      netRevenue: round2(Number(row.netRevenue ?? 0)),
    }));
  }

  async getNewClientsCount(
    organizationId: string,
    headquarterIds: string[],
    startUtc: Date,
    endUtc: Date,
    filterByHeadquarter: boolean,
  ): Promise<number> {
    if (filterByHeadquarter && headquarterIds.length === 0) {
      return 0;
    }

    const params: unknown[] = [organizationId, startUtc, endUtc];
    let hqClause = '';
    if (filterByHeadquarter) {
      const placeholders = headquarterIds.map(() => '?').join(', ');
      hqClause = `AND preferred_headquarter_id IN (${placeholders})`;
      params.push(...headquarterIds);
    }

    const rows: RawAmountRow[] = await this.dataSource.query(
      `SELECT COUNT(*) AS total
       FROM clients
       WHERE organization_id = ?
         AND deleted_at IS NULL
         AND created_at BETWEEN ? AND ?
         ${hqClause}`,
      params,
    );

    return Number(rows[0]?.total ?? 0);
  }

  async getStaffWorkingTodayIds(
    organizationId: string,
    headquarterIds: string[],
    isoDayOfWeek: number,
    nowUtc: Date,
  ): Promise<StaffWorkingTodayIdsResult> {
    if (headquarterIds.length === 0) {
      return { scheduledStaffIds: [], timeOffStaffIds: [] };
    }

    const placeholders = headquarterIds.map(() => '?').join(', ');
    const [scheduledRows, timeOffRows]: [RawStaffIdRow[], RawStaffIdRow[]] =
      await Promise.all([
        this.dataSource.query(
          `SELECT DISTINCT swh.staff_id AS staffId
           FROM staff_working_hours swh
           INNER JOIN staff s
             ON s.id = swh.staff_id
            AND s.organization_id = swh.organization_id
           WHERE swh.organization_id = ?
             AND swh.headquarter_id IN (${placeholders})
             AND swh.day_of_week = ?
             AND s.status = 'active'
             AND s.deleted_at IS NULL`,
          [organizationId, ...headquarterIds, isoDayOfWeek],
        ),
        this.dataSource.query(
          `SELECT DISTINCT sto.staff_id AS staffId
           FROM staff_time_off sto
           WHERE sto.organization_id = ?
             AND sto.starts_at <= ?
             AND sto.ends_at > ?`,
          [organizationId, nowUtc, nowUtc],
        ),
      ]);

    return {
      scheduledStaffIds: scheduledRows.map((r) => r.staffId),
      timeOffStaffIds: timeOffRows.map((r) => r.staffId),
    };
  }

  async getUpcomingAppointments(
    organizationId: string,
    headquarterIds: string[],
    fromUtc: Date,
    limit = 10,
  ): Promise<UpcomingAppointmentItemDto[]> {
    if (headquarterIds.length === 0) {
      return [];
    }

    const placeholders = headquarterIds.map(() => '?').join(', ');
    const rows: RawUpcomingRow[] = await this.dataSource.query(
      `SELECT vas.appointment_id AS id,
              vas.headquarter_id AS idHeadquarter,
              h.name AS headquarterName,
              CONCAT(c.first_name, ' ', c.last_name) AS clientName,
              CONCAT(s.first_name, ' ', s.last_name) AS staffName,
              (
                SELECT aps.service_name
                FROM appointment_services aps
                WHERE aps.appointment_id = vas.appointment_id
                  AND aps.organization_id = vas.organization_id
                ORDER BY aps.created_at ASC
                LIMIT 1
              ) AS serviceName,
              vas.status,
              vas.start_at AS startAt,
              vas.end_at AS endAt,
              vas.final_price AS finalPrice,
              vas.payment_status AS paymentStatus
       FROM v_appointment_summaries vas
       INNER JOIN headquarters h ON h.id = vas.headquarter_id
       INNER JOIN clients c ON c.id = vas.client_id
       INNER JOIN staff s ON s.id = vas.staff_id
       WHERE vas.organization_id = ?
         AND vas.headquarter_id IN (${placeholders})
         AND vas.status IN ('pending', 'confirmed', 'in_progress')
         AND vas.start_at >= ?
       ORDER BY vas.start_at ASC
       LIMIT ?`,
      [organizationId, ...headquarterIds, fromUtc, limit],
    );

    return rows.map((row) => ({
      id: row.id,
      idHeadquarter: row.idHeadquarter,
      headquarterName: row.headquarterName,
      clientName: row.clientName.trim(),
      staffName: row.staffName.trim(),
      serviceName: row.serviceName ?? '',
      status: row.status,
      startAt:
        row.startAt instanceof Date
          ? row.startAt.toISOString()
          : new Date(row.startAt).toISOString(),
      endAt: row.endAt
        ? row.endAt instanceof Date
          ? row.endAt.toISOString()
          : new Date(row.endAt).toISOString()
        : null,
      finalPrice: round2(Number(row.finalPrice ?? 0)),
      paymentStatus: row.paymentStatus ?? 'pending',
    }));
  }
}
