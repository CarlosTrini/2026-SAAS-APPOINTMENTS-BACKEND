import { Injectable } from '@nestjs/common';
import {
  DataSource,
  type EntityManager,
  In,
  IsNull,
  Repository,
} from 'typeorm';
import { ClientEntity } from '@modules/clients/entities/client.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { AppointmentServiceEntity } from '../entities/appointment-service.entity.js';
import {
  AppointmentEntity,
  type AppointmentStatus,
} from '../entities/appointment.entity.js';
import type { PaymentStatus } from '../entities/payment.entity.js';

export interface FindPaginatedAppointmentsParams {
  organizationId: string;
  page: number;
  limit: number;
  idHeadquarter?: string;
  idStaff?: string;
  idClient?: string;
  status?: AppointmentStatus;
  startDate?: Date;
  endDate?: Date;
  search?: string;
  allowedHeadquarterIds?: string[];
}

export interface AppointmentSummaryRow {
  appointmentId: string;
  durationMinutes: number;
  subtotal: number;
  discountPercent: number;
  finalPrice: number;
  amountPaid: number;
  paymentStatus: PaymentStatus;
}

export interface ServiceCatalogSnapshotRow {
  id: string;
  name: string;
  price: number;
  discountPercent: number;
  durationMinutes: number;
  priceOverride: number | null;
}

export interface AppointmentRelatedEntities {
  clientMap: Map<string, { name: string; phone: string }>;
  staffMap: Map<string, string>;
  headquarterMap: Map<string, string>;
}

export interface AppointmentMetricsSummary {
  total: number;
  byStatus: Record<AppointmentStatus, number>;
  completedRate: number;
  noShowRate: number;
  totalRevenue: number;
  pendingBalance: number;
}

interface RawSummaryRow {
  appointmentId: string;
  durationMinutes: string | number;
  subtotal: string | number;
  discountPercent: string | number;
  finalPrice: string | number;
  amountPaid: string | number;
  paymentStatus: PaymentStatus;
}

interface RawServiceSnapshotRow {
  id: string;
  name: string;
  price: string | number;
  discountPercent: string | number;
  durationMinutes: string | number;
  priceOverride: string | number | null;
}

interface RawCountRow {
  total: string | number;
}

interface RawMetricsStatusRow {
  status: AppointmentStatus;
  count: string | number;
}

interface RawMetricsFinanceRow {
  totalRevenue: string | number | null;
  pendingBalance: string | number | null;
}

@Injectable()
export class AppointmentRepository extends Repository<AppointmentEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(AppointmentEntity, dataSource.createEntityManager());
  }

  async findPaginatedByOrganization(
    params: FindPaginatedAppointmentsParams,
  ): Promise<[AppointmentEntity[], number]> {
    const {
      organizationId,
      page,
      limit,
      idHeadquarter,
      idStaff,
      idClient,
      status,
      startDate,
      endDate,
      search,
      allowedHeadquarterIds,
    } = params;

    if (allowedHeadquarterIds && allowedHeadquarterIds.length === 0) {
      return [[], 0];
    }

    const qb = this.createQueryBuilder('apt').where(
      'apt.organizationId = :organizationId',
      { organizationId },
    );

    if (idHeadquarter) {
      qb.andWhere('apt.headquarterId = :idHeadquarter', { idHeadquarter });
    }

    if (allowedHeadquarterIds) {
      qb.andWhere('apt.headquarterId IN (:...allowedHeadquarterIds)', {
        allowedHeadquarterIds,
      });
    }

    if (idStaff) {
      qb.andWhere('apt.staffId = :idStaff', { idStaff });
    }

    if (idClient) {
      qb.andWhere('apt.clientId = :idClient', { idClient });
    }

    if (status) {
      qb.andWhere('apt.status = :status', { status });
    }

    if (startDate) {
      qb.andWhere('apt.startAt >= :startDate', { startDate });
    }

    if (endDate) {
      qb.andWhere('apt.startAt <= :endDate', { endDate });
    }

    if (search && search.length > 0) {
      qb.andWhere(
        `(EXISTS (
            SELECT 1 FROM clients c
            WHERE c.id = apt.client_id
              AND c.organization_id = :organizationId
              AND (c.first_name LIKE :search OR c.last_name LIKE :search OR c.phone LIKE :search)
          ) OR EXISTS (
            SELECT 1 FROM appointment_services aps
            WHERE aps.appointment_id = apt.id
              AND aps.organization_id = :organizationId
              AND aps.service_name LIKE :search
          ) OR apt.notes LIKE :search)`,
        { search: `%${search}%` },
      );
    }

    qb.orderBy('apt.startAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    return qb.getManyAndCount();
  }

  async findByIdAndOrganization(
    id: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<AppointmentEntity | null> {
    const repo = manager ? manager.getRepository(AppointmentEntity) : this;
    return repo.findOne({
      where: { id, organizationId },
    });
  }

  async findSummariesByAppointmentIds(
    appointmentIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<Map<string, AppointmentSummaryRow>> {
    const map = new Map<string, AppointmentSummaryRow>();
    if (appointmentIds.length === 0) {
      return map;
    }

    const placeholders = appointmentIds.map(() => '?').join(', ');
    const executor = manager ?? this.dataSource;
    const rows: RawSummaryRow[] = await executor.query(
      `SELECT appointment_id AS appointmentId,
              duration_minutes AS durationMinutes,
              subtotal,
              discount_percent AS discountPercent,
              final_price AS finalPrice,
              amount_paid AS amountPaid,
              payment_status AS paymentStatus
       FROM v_appointment_summaries
       WHERE organization_id = ?
         AND appointment_id IN (${placeholders})`,
      [organizationId, ...appointmentIds],
    );

    for (const row of rows) {
      map.set(row.appointmentId, {
        appointmentId: row.appointmentId,
        durationMinutes: Number(row.durationMinutes ?? 0),
        subtotal: Number(row.subtotal ?? 0),
        discountPercent: Number(row.discountPercent ?? 0),
        finalPrice: Number(row.finalPrice ?? 0),
        amountPaid: Number(row.amountPaid ?? 0),
        paymentStatus: row.paymentStatus ?? 'pending',
      });
    }

    return map;
  }

  async findItemsByAppointmentIds(
    appointmentIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<AppointmentServiceEntity[]> {
    if (appointmentIds.length === 0) {
      return [];
    }

    return (manager ?? this.dataSource)
      .getRepository(AppointmentServiceEntity)
      .find({
        where: {
          organizationId,
          appointmentId: In(appointmentIds),
        },
        order: { createdAt: 'ASC' },
      });
  }

  async findRelatedEntitiesBatch(
    appointments: readonly AppointmentEntity[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<AppointmentRelatedEntities> {
    const clientIds = [...new Set(appointments.map((a) => a.clientId))];
    const staffIds = [...new Set(appointments.map((a) => a.staffId))];
    const hqIds = [...new Set(appointments.map((a) => a.headquarterId))];

    const runner = manager ?? this.dataSource;
    const [clients, staffMembers, headquarters] = await Promise.all([
      clientIds.length > 0
        ? runner.getRepository(ClientEntity).find({
            select: { id: true, firstName: true, lastName: true, phone: true },
            where: { id: In(clientIds), organizationId },
          })
        : Promise.resolve([]),
      staffIds.length > 0
        ? runner.getRepository(StaffEntity).find({
            select: { id: true, firstName: true, lastName: true },
            where: { id: In(staffIds), organizationId },
          })
        : Promise.resolve([]),
      hqIds.length > 0
        ? runner.getRepository(HeadquarterEntity).find({
            select: { id: true, name: true },
            where: { id: In(hqIds), organizationId },
          })
        : Promise.resolve([]),
    ]);

    const clientMap = new Map<string, { name: string; phone: string }>();
    for (const c of clients) {
      clientMap.set(c.id, {
        name: `${c.firstName} ${c.lastName}`.trim(),
        phone: c.phone,
      });
    }

    const staffMap = new Map<string, string>();
    for (const s of staffMembers) {
      staffMap.set(s.id, `${s.firstName} ${s.lastName}`.trim());
    }

    const headquarterMap = new Map<string, string>();
    for (const h of headquarters) {
      headquarterMap.set(h.id, h.name);
    }

    return { clientMap, staffMap, headquarterMap };
  }

  async findAssignedHeadquarterIdsForStaff(
    staffId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<string[]> {
    const rows = await (manager ?? this.dataSource)
      .getRepository(StaffHeadquarterEntity)
      .find({
        select: { headquarterId: true },
        where: { staffId, organizationId },
      });

    return rows.map((row) => row.headquarterId);
  }

  async findOrganizationDefaultCurrency(
    organizationId: string,
    manager?: EntityManager,
  ): Promise<string> {
    const org = await (manager ?? this.dataSource)
      .getRepository(OrganizationEntity)
      .findOne({
        select: { id: true, defaultCurrency: true },
        where: { id: organizationId, deletedAt: IsNull() },
      });
    return org?.defaultCurrency ?? 'MXN';
  }

  async headquarterBelongsToOrganization(
    headquarterId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const count = await (manager ?? this.dataSource)
      .getRepository(HeadquarterEntity)
      .count({
        where: { id: headquarterId, organizationId, deletedAt: IsNull() },
      });
    return count > 0;
  }

  async clientBelongsToOrganization(
    clientId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const count = await (manager ?? this.dataSource)
      .getRepository(ClientEntity)
      .count({
        where: { id: clientId, organizationId, deletedAt: IsNull() },
      });
    return count > 0;
  }

  async staffBelongsToOrganization(
    staffId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const count = await (manager ?? this.dataSource)
      .getRepository(StaffEntity)
      .count({
        where: { id: staffId, organizationId, deletedAt: IsNull() },
      });
    return count > 0;
  }

  async findServicesForSnapshot(
    organizationId: string,
    headquarterId: string,
    serviceIds: string[],
    manager?: EntityManager,
  ): Promise<ServiceCatalogSnapshotRow[]> {
    if (serviceIds.length === 0) {
      return [];
    }

    const uniqueIds = [...new Set(serviceIds)];
    const placeholders = uniqueIds.map(() => '?').join(', ');
    const executor = manager ?? this.dataSource;

    const rows: RawServiceSnapshotRow[] = await executor.query(
      `SELECT s.id,
              s.name,
              s.price,
              s.discount_percent AS discountPercent,
              s.duration_minutes AS durationMinutes,
              sh.price_override AS priceOverride
       FROM services s
       LEFT JOIN service_headquarters sh
         ON sh.service_id = s.id
        AND sh.organization_id = s.organization_id
        AND sh.headquarter_id = ?
       WHERE s.organization_id = ?
         AND s.deleted_at IS NULL
         AND s.id IN (${placeholders})`,
      [headquarterId, organizationId, ...uniqueIds],
    );

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      price: Number(row.price),
      discountPercent: Number(row.discountPercent),
      durationMinutes: Number(row.durationMinutes),
      priceOverride:
        row.priceOverride !== null && row.priceOverride !== undefined
          ? Number(row.priceOverride)
          : null,
    }));
  }

  async hasHeadquarterClosure(
    organizationId: string,
    headquarterId: string,
    startAt: Date,
    endAt: Date | null,
    manager?: EntityManager,
  ): Promise<boolean> {
    const executor = manager ?? this.dataSource;
    const rows: RawCountRow[] =
      endAt !== null
        ? await executor.query(
            `SELECT COUNT(*) AS total
             FROM headquarter_closures
             WHERE organization_id = ?
               AND headquarter_id = ?
               AND starts_at < ?
               AND ends_at > ?`,
            [organizationId, headquarterId, endAt, startAt],
          )
        : await executor.query(
            `SELECT COUNT(*) AS total
             FROM headquarter_closures
             WHERE organization_id = ?
               AND headquarter_id = ?
               AND starts_at <= ?
               AND ends_at > ?`,
            [organizationId, headquarterId, startAt, startAt],
          );

    return Number(rows[0]?.total ?? 0) > 0;
  }

  async hasStaffTimeOff(
    organizationId: string,
    staffId: string,
    startAt: Date,
    endAt: Date | null,
    manager?: EntityManager,
  ): Promise<boolean> {
    const executor = manager ?? this.dataSource;
    const rows: RawCountRow[] =
      endAt !== null
        ? await executor.query(
            `SELECT COUNT(*) AS total
             FROM staff_time_off
             WHERE organization_id = ?
               AND staff_id = ?
               AND starts_at < ?
               AND ends_at > ?`,
            [organizationId, staffId, endAt, startAt],
          )
        : await executor.query(
            `SELECT COUNT(*) AS total
             FROM staff_time_off
             WHERE organization_id = ?
               AND staff_id = ?
               AND starts_at <= ?
               AND ends_at > ?`,
            [organizationId, staffId, startAt, startAt],
          );

    return Number(rows[0]?.total ?? 0) > 0;
  }

  async hasOverlappingActiveAppointment(
    organizationId: string,
    staffId: string,
    startAt: Date,
    endAt: Date,
    excludeAppointmentId?: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const executor = manager ?? this.dataSource;
    const params: unknown[] = [organizationId, staffId, endAt, startAt];
    let excludeClause = '';

    if (excludeAppointmentId) {
      excludeClause = 'AND id != ?';
      params.push(excludeAppointmentId);
    }

    const rows: RawCountRow[] = await executor.query(
      `SELECT COUNT(*) AS total
       FROM appointments
       WHERE organization_id = ?
         AND staff_id = ?
         AND status IN ('pending', 'confirmed', 'in_progress')
         AND end_at IS NOT NULL
         AND start_at < ?
         AND end_at > ?
         ${excludeClause}`,
      params,
    );

    return Number(rows[0]?.total ?? 0) > 0;
  }

  async getOrganizationMetrics(
    organizationId: string,
    headquarterId?: string,
    allowedHeadquarterIds?: string[],
  ): Promise<AppointmentMetricsSummary> {
    const emptyByStatus: Record<AppointmentStatus, number> = {
      pending: 0,
      confirmed: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
      no_show: 0,
      rescheduled: 0,
    };

    if (allowedHeadquarterIds && allowedHeadquarterIds.length === 0) {
      return {
        total: 0,
        byStatus: emptyByStatus,
        completedRate: 0,
        noShowRate: 0,
        totalRevenue: 0,
        pendingBalance: 0,
      };
    }

    const clauses: string[] = [];
    const params: unknown[] = [organizationId];

    if (headquarterId) {
      clauses.push('AND headquarter_id = ?');
      params.push(headquarterId);
    }

    if (allowedHeadquarterIds) {
      const placeholders = allowedHeadquarterIds.map(() => '?').join(', ');
      clauses.push(`AND headquarter_id IN (${placeholders})`);
      params.push(...allowedHeadquarterIds);
    }

    const hqFilter = clauses.join(' ');

    const [statusRows, financeRows]: [
      RawMetricsStatusRow[],
      RawMetricsFinanceRow[],
    ] = await Promise.all([
      this.dataSource.query(
        `SELECT status, COUNT(*) AS count
         FROM appointments
         WHERE organization_id = ?
           ${hqFilter}
         GROUP BY status`,
        params,
      ),
      this.dataSource.query(
        `SELECT SUM(amount_paid) AS totalRevenue,
                SUM(CASE
                  WHEN status NOT IN ('cancelled', 'no_show') AND final_price > amount_paid
                  THEN final_price - amount_paid
                  ELSE 0
                END) AS pendingBalance
         FROM v_appointment_summaries
         WHERE organization_id = ?
           ${hqFilter}`,
        params,
      ),
    ]);

    const byStatus: Record<AppointmentStatus, number> = { ...emptyByStatus };

    let total = 0;
    for (const row of statusRows) {
      const count = Number(row.count);
      total += count;
      if (row.status in byStatus) {
        byStatus[row.status] = count;
      }
    }

    const completedRate =
      total > 0 ? Math.round((byStatus.completed / total) * 10000) / 100 : 0;
    const noShowRate =
      total > 0 ? Math.round((byStatus.no_show / total) * 10000) / 100 : 0;

    return {
      total,
      byStatus,
      completedRate,
      noShowRate,
      totalRevenue:
        Math.round(Number(financeRows[0]?.totalRevenue ?? 0) * 100) / 100,
      pendingBalance:
        Math.round(Number(financeRows[0]?.pendingBalance ?? 0) * 100) / 100,
    };
  }
}
