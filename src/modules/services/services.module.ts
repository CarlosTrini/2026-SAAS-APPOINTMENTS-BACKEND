import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { ServicesController } from './controllers/services.controller.js';
import { ServiceCategoryEntity } from './entities/service-category.entity.js';
import { ServiceHeadquarterEntity } from './entities/service-headquarter.entity.js';
import { ServiceStaffEntity } from './entities/service-staff.entity.js';
import { ServiceEntity } from './entities/service.entity.js';
import { ServiceCategoryRepository } from './repositories/service-category.repository.js';
import { ServiceRepository } from './repositories/service.repository.js';
import { CreateServiceCategoryService } from './services/create-service-category.service.js';
import { CreateServiceService } from './services/create-service.service.js';
import { DeleteServiceService } from './services/delete-service.service.js';
import { GetServiceByIdService } from './services/get-service-by-id.service.js';
import { GetServiceCategoriesService } from './services/get-service-categories.service.js';
import { GetServiceMetricsService } from './services/get-service-metrics.service.js';
import { GetServicesPaginatedService } from './services/get-services-paginated.service.js';
import { UpdateServiceService } from './services/update-service.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ServiceCategoryEntity,
      ServiceEntity,
      ServiceHeadquarterEntity,
      ServiceStaffEntity,
      HeadquarterEntity,
      StaffEntity,
      StaffHeadquarterEntity,
    ]),
  ],
  controllers: [ServicesController],
  providers: [
    ServiceCategoryRepository,
    ServiceRepository,
    GetServiceCategoriesService,
    CreateServiceCategoryService,
    GetServicesPaginatedService,
    GetServiceMetricsService,
    GetServiceByIdService,
    CreateServiceService,
    UpdateServiceService,
    DeleteServiceService,
  ],
  exports: [
    GetServiceCategoriesService,
    CreateServiceCategoryService,
    GetServicesPaginatedService,
    GetServiceMetricsService,
    GetServiceByIdService,
    CreateServiceService,
    UpdateServiceService,
    DeleteServiceService,
  ],
})
export class ServicesModule {}
