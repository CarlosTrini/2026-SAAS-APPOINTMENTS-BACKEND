import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, Repository } from 'typeorm';
import { ServiceCategoryEntity } from '../entities/service-category.entity.js';

@Injectable()
export class ServiceCategoryRepository extends Repository<ServiceCategoryEntity> {
  constructor(dataSource: DataSource) {
    super(ServiceCategoryEntity, dataSource.createEntityManager());
  }

  async findAllByOrganization(
    organizationId: string,
  ): Promise<ServiceCategoryEntity[]> {
    return this.find({
      where: { organizationId },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async findByIdAndOrganization(
    id: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ServiceCategoryEntity | null> {
    const repo = manager ? manager.getRepository(ServiceCategoryEntity) : this;
    return repo.findOne({
      where: { id, organizationId },
    });
  }

  async existsByNameInOrganization(
    organizationId: string,
    name: string,
  ): Promise<boolean> {
    const count = await this.createQueryBuilder('cat')
      .where('cat.organizationId = :organizationId', { organizationId })
      .andWhere('LOWER(cat.name) = LOWER(:name)', { name: name.trim() })
      .getCount();

    return count > 0;
  }

  async createCategory(data: {
    organizationId: string;
    name: string;
    sortOrder: number;
  }): Promise<ServiceCategoryEntity> {
    const entity = this.create(data);
    return this.save(entity);
  }
}
