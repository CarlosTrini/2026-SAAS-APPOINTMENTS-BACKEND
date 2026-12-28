import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, Repository } from 'typeorm';
import { OrganizationEntity } from '../entities/organization.entity.js';

@Injectable()
export class OrganizationRepository extends Repository<OrganizationEntity> {
  constructor(dataSource: DataSource) {
    super(OrganizationEntity, dataSource.createEntityManager());
  }

  async findActiveById(id: string): Promise<OrganizationEntity | null> {
    return this.findOne({
      where: {
        id,
        deletedAt: IsNull(),
      },
    });
  }

  async updateActiveById(
    id: string,
    data: Partial<OrganizationEntity>,
  ): Promise<OrganizationEntity | null> {
    const existing = await this.findActiveById(id);
    if (!existing) {
      return null;
    }

    const merged = this.merge(existing, data);
    return this.save(merged);
  }
}
