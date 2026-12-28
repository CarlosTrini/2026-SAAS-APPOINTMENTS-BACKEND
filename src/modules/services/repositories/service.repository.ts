import { Injectable } from '@nestjs/common';
import {
  DataSource,
  type EntityManager,
  In,
  IsNull,
  Repository,
} from 'typeorm';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { ServiceHeadquarterEntity } from '../entities/service-headquarter.entity.js';
import { ServiceStaffEntity } from '../entities/service-staff.entity.js';
import { ServiceEntity } from '../entities/service.entity.js';

export interface FindPaginatedServicesParams {
  organizationId: string;
  page: number;
  limit: number;
  search?: string;
  idHeadquarter?: string;
  categoryId?: string;
  isAvailable?: boolean;
  allowedHeadquarterIds?: string[];
}

export interface ServiceCategoryMetricRow {
  categoryId: string | null;
  categoryName: string;
  count: number;
}

export interface ServiceMetricsSummary {
  total: number;
  available: number;
  unavailable: number;
  averagePrice: number;
  averageDuration: number;
  byCategory: ServiceCategoryMetricRow[];
}

interface RawServiceMetricsRow {
  total: string | number;
  available: string | number | null;
  unavailable: string | number | null;
  averagePrice: string | number | null;
  averageDuration: string | number | null;
}

interface RawServiceCategoryAggRow {
  categoryId: string | null;
  categoryName: string | null;
  count: string | number;
}

@Injectable()
export class ServiceRepository extends Repository<ServiceEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(ServiceEntity, dataSource.createEntityManager());
  }

  async findPaginatedByOrganization(
    params: FindPaginatedServicesParams,
  ): Promise<[ServiceEntity[], number]> {
    const {
      organizationId,
      page,
      limit,
      search,
      idHeadquarter,
      categoryId,
      isAvailable,
      allowedHeadquarterIds,
    } = params;

    if (allowedHeadquarterIds && allowedHeadquarterIds.length === 0) {
      return [[], 0];
    }

    const qb = this.createQueryBuilder('service')
      .leftJoinAndSelect('service.category', 'category')
      .where('service.organizationId = :organizationId', { organizationId })
      .andWhere('service.deletedAt IS NULL');

    if (categoryId) {
      qb.andWhere('service.categoryId = :categoryId', { categoryId });
    }

    if (isAvailable !== undefined) {
      qb.andWhere('service.isAvailable = :isAvailable', { isAvailable });
    }

    if (search && search.length > 0) {
      qb.andWhere(
        '(service.name LIKE :search OR service.description LIKE :search OR category.name LIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (idHeadquarter) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM service_headquarters sh
          WHERE sh.service_id = service.id
            AND sh.organization_id = :organizationId
            AND sh.headquarter_id = :idHeadquarter
        )`,
        { idHeadquarter },
      );
    }

    if (allowedHeadquarterIds) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM service_headquarters sh_allowed
          WHERE sh_allowed.service_id = service.id
            AND sh_allowed.organization_id = :organizationId
            AND sh_allowed.headquarter_id IN (:...allowedHeadquarterIds)
        )`,
        { allowedHeadquarterIds },
      );
    }

    qb.orderBy('service.name', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    return qb.getManyAndCount();
  }

  async findActiveByIdAndOrganization(
    id: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ServiceEntity | null> {
    const repo = manager ? manager.getRepository(ServiceEntity) : this;
    return repo.findOne({
      where: {
        id,
        organizationId,
        deletedAt: IsNull(),
      },
      relations: { category: true },
    });
  }

  async existsActiveByName(
    organizationId: string,
    name: string,
    excludeServiceId?: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = manager ? manager.getRepository(ServiceEntity) : this;
    const qb = repo
      .createQueryBuilder('service')
      .where('service.organizationId = :organizationId', { organizationId })
      .andWhere('LOWER(service.name) = LOWER(:name)', { name: name.trim() })
      .andWhere('service.deletedAt IS NULL');

    if (excludeServiceId) {
      qb.andWhere('service.id != :excludeServiceId', { excludeServiceId });
    }

    return (await qb.getCount()) > 0;
  }

  async findServiceHeadquartersByServiceIds(
    serviceIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ServiceHeadquarterEntity[]> {
    if (serviceIds.length === 0) {
      return [];
    }

    return (manager ?? this.dataSource)
      .getRepository(ServiceHeadquarterEntity)
      .find({
        where: {
          organizationId,
          serviceId: In(serviceIds),
        },
      });
  }

  async findServiceStaffByServiceIds(
    serviceIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ServiceStaffEntity[]> {
    if (serviceIds.length === 0) {
      return [];
    }

    return (manager ?? this.dataSource)
      .getRepository(ServiceStaffEntity)
      .find({
        where: {
          organizationId,
          serviceId: In(serviceIds),
        },
      });
  }

  async findAssignedHeadquarterIdsForStaff(
    staffId: string,
    organizationId: string,
  ): Promise<string[]> {
    const rows = await this.dataSource
      .getRepository(StaffHeadquarterEntity)
      .find({
        select: { headquarterId: true },
        where: { staffId, organizationId },
      });

    return rows.map((row) => row.headquarterId);
  }

  async findValidHeadquarterIdsInOrganization(
    headquarterIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<string[]> {
    if (headquarterIds.length === 0) {
      return [];
    }

    const uniqueIds = [...new Set(headquarterIds)];
    const rows = await (manager ?? this.dataSource)
      .getRepository(HeadquarterEntity)
      .find({
        select: { id: true },
        where: {
          id: In(uniqueIds),
          organizationId,
          deletedAt: IsNull(),
        },
      });

    return rows.map((row) => row.id);
  }

  async findValidStaffIdsInOrganization(
    staffIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<string[]> {
    if (staffIds.length === 0) {
      return [];
    }

    const uniqueIds = [...new Set(staffIds)];
    const rows = await (manager ?? this.dataSource)
      .getRepository(StaffEntity)
      .find({
        select: { id: true },
        where: {
          id: In(uniqueIds),
          organizationId,
          deletedAt: IsNull(),
        },
      });

    return rows.map((row) => row.id);
  }

  async getOrganizationMetrics(
    organizationId: string,
  ): Promise<ServiceMetricsSummary> {
    const [summaryRows, categoryRows]: [
      RawServiceMetricsRow[],
      RawServiceCategoryAggRow[],
    ] = await Promise.all([
      this.dataSource.query(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN is_available = 1 THEN 1 ELSE 0 END) AS available,
                SUM(CASE WHEN is_available = 0 THEN 1 ELSE 0 END) AS unavailable,
                AVG(price) AS averagePrice,
                AVG(duration_minutes) AS averageDuration
         FROM services
         WHERE organization_id = ?
           AND deleted_at IS NULL`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT s.category_id AS categoryId,
                COALESCE(c.name, 'Uncategorized') AS categoryName,
                COUNT(*) AS count
         FROM services s
         LEFT JOIN service_categories c ON c.id = s.category_id
         WHERE s.organization_id = ?
           AND s.deleted_at IS NULL
         GROUP BY s.category_id, COALESCE(c.name, 'Uncategorized')
         ORDER BY count DESC, categoryName ASC`,
        [organizationId],
      ),
    ]);

    const summary = summaryRows[0];
    return {
      total: Number(summary?.total ?? 0),
      available: Number(summary?.available ?? 0),
      unavailable: Number(summary?.unavailable ?? 0),
      averagePrice:
        summary?.averagePrice !== null && summary?.averagePrice !== undefined
          ? Math.round(Number(summary.averagePrice) * 100) / 100
          : 0,
      averageDuration:
        summary?.averageDuration !== null &&
        summary?.averageDuration !== undefined
          ? Math.round(Number(summary.averageDuration))
          : 0,
      byCategory: categoryRows.map((row) => ({
        categoryId: row.categoryId,
        categoryName: row.categoryName ?? 'Uncategorized',
        count: Number(row.count),
      })),
    };
  }

  async softDeleteByIdAndOrganization(
    id: string,
    organizationId: string,
  ): Promise<void> {
    await this.update(
      { id, organizationId, deletedAt: IsNull() },
      { deletedAt: new Date() },
    );
  }
}
