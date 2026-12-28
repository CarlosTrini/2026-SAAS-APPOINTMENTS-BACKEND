import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { StaffController } from './controllers/staff.controller.js';
import { PermissionEntity } from './entities/permission.entity.js';
import { RolePermissionEntity } from './entities/role-permission.entity.js';
import { RoleEntity } from './entities/role.entity.js';
import { StaffHeadquarterEntity } from './entities/staff-headquarter.entity.js';
import { StaffPermissionEntity } from './entities/staff-permission.entity.js';
import { StaffTimeOffEntity } from './entities/staff-time-off.entity.js';
import { StaffWorkingHourEntity } from './entities/staff-working-hour.entity.js';
import { StaffEntity } from './entities/staff.entity.js';
import { StaffTimeOffRepository } from './repositories/staff-time-off.repository.js';
import { StaffRepository } from './repositories/staff.repository.js';
import { CreateStaffTimeOffService } from './services/create-staff-time-off.service.js';
import { CreateStaffService } from './services/create-staff.service.js';
import { DeleteStaffTimeOffService } from './services/delete-staff-time-off.service.js';
import { DeleteStaffService } from './services/delete-staff.service.js';
import { GetStaffByIdService } from './services/get-staff-by-id.service.js';
import { GetStaffMetricsService } from './services/get-staff-metrics.service.js';
import { GetStaffPaginatedService } from './services/get-staff-paginated.service.js';
import { GetStaffTimeOffService } from './services/get-staff-time-off.service.js';
import { UpdateStaffService } from './services/update-staff.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StaffEntity,
      RoleEntity,
      PermissionEntity,
      RolePermissionEntity,
      StaffHeadquarterEntity,
      StaffWorkingHourEntity,
      StaffPermissionEntity,
      StaffTimeOffEntity,
      HeadquarterEntity,
    ]),
  ],
  controllers: [StaffController],
  providers: [
    StaffRepository,
    StaffTimeOffRepository,
    GetStaffPaginatedService,
    GetStaffMetricsService,
    GetStaffByIdService,
    CreateStaffService,
    UpdateStaffService,
    DeleteStaffService,
    GetStaffTimeOffService,
    CreateStaffTimeOffService,
    DeleteStaffTimeOffService,
  ],
  exports: [
    GetStaffPaginatedService,
    GetStaffMetricsService,
    GetStaffByIdService,
    CreateStaffService,
    UpdateStaffService,
    DeleteStaffService,
    GetStaffTimeOffService,
    CreateStaffTimeOffService,
    DeleteStaffTimeOffService,
  ],
})
export class StaffModule {}
