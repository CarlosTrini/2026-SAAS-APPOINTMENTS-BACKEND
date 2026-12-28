import { Injectable } from '@nestjs/common';
import {
  DataSource,
  type EntityManager,
  In,
  IsNull,
  Repository,
} from 'typeorm';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { ServiceEntity } from '@modules/services/entities/service.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { ClientHistoryAttachmentEntity } from '../entities/client-history-attachment.entity.js';
import { ClientHistoryEntity } from '../entities/client-history.entity.js';

interface RawStaffNameRow {
  id: string;
  firstName: string;
  lastName: string;
}

interface RawAppointmentExistsRow {
  id: string;
}

@Injectable()
export class ClientHistoryRepository extends Repository<ClientHistoryEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(ClientHistoryEntity, dataSource.createEntityManager());
  }

  async findByClient(
    clientId: string,
    organizationId: string,
  ): Promise<ClientHistoryEntity[]> {
    return this.find({
      where: { clientId, organizationId },
      order: { performedAt: 'DESC', createdAt: 'DESC' },
    });
  }

  async findAttachmentsByHistoryIds(
    historyIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ClientHistoryAttachmentEntity[]> {
    if (historyIds.length === 0) {
      return [];
    }

    return (manager ?? this.dataSource)
      .getRepository(ClientHistoryAttachmentEntity)
      .find({
        where: {
          organizationId,
          clientHistoryId: In(historyIds),
        },
        order: { sortOrder: 'ASC', createdAt: 'ASC' },
      });
  }

  async findStaffNamesByIds(
    staffIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<Map<string, string>> {
    if (staffIds.length === 0) {
      return new Map();
    }

    const uniqueIds = [...new Set(staffIds)];
    const rows: RawStaffNameRow[] = await (manager ?? this.dataSource)
      .getRepository(StaffEntity)
      .find({
        select: { id: true, firstName: true, lastName: true },
        where: {
          id: In(uniqueIds),
          organizationId,
        },
      });

    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(row.id, `${row.firstName} ${row.lastName}`.trim());
    }
    return map;
  }

  async headquarterBelongsToOrganization(
    headquarterId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const count = await (manager ?? this.dataSource)
      .getRepository(HeadquarterEntity)
      .count({
        where: {
          id: headquarterId,
          organizationId,
          deletedAt: IsNull(),
        },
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
        where: {
          id: staffId,
          organizationId,
          deletedAt: IsNull(),
        },
      });
    return count > 0;
  }

  async serviceBelongsToOrganization(
    serviceId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const count = await (manager ?? this.dataSource)
      .getRepository(ServiceEntity)
      .count({
        where: {
          id: serviceId,
          organizationId,
          deletedAt: IsNull(),
        },
      });
    return count > 0;
  }

  async appointmentBelongsToClientInOrganization(
    appointmentId: string,
    clientId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const executor = manager ?? this.dataSource;
    const rows: RawAppointmentExistsRow[] = await executor.query(
      `SELECT id
       FROM appointments
       WHERE id = ?
         AND client_id = ?
         AND organization_id = ?
       LIMIT 1`,
      [appointmentId, clientId, organizationId],
    );
    return rows.length > 0;
  }

  async deleteByIdAndClient(
    historyId: string,
    clientId: string,
    organizationId: string,
  ): Promise<boolean> {
    const result = await this.delete({
      id: historyId,
      clientId,
      organizationId,
    });
    return (result.affected ?? 0) > 0;
  }
}
