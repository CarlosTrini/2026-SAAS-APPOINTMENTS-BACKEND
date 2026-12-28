import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { HeadquartersController } from './controllers/headquarters.controller.js';
import { HeadquarterBusinessHourEntity } from './entities/headquarter-business-hour.entity.js';
import { HeadquarterClosureEntity } from './entities/headquarter-closure.entity.js';
import { HeadquarterEntity } from './entities/headquarter.entity.js';
import { HeadquarterClosureRepository } from './repositories/headquarter-closure.repository.js';
import { HeadquarterRepository } from './repositories/headquarter.repository.js';
import { CreateHeadquarterClosureService } from './services/create-headquarter-closure.service.js';
import { CreateHeadquarterService } from './services/create-headquarter.service.js';
import { DeleteHeadquarterClosureService } from './services/delete-headquarter-closure.service.js';
import { DeleteHeadquarterService } from './services/delete-headquarter.service.js';
import { GetHeadquarterByIdService } from './services/get-headquarter-by-id.service.js';
import { GetHeadquarterClosuresService } from './services/get-headquarter-closures.service.js';
import { GetHeadquartersService } from './services/get-headquarters.service.js';
import { UpdateHeadquarterService } from './services/update-headquarter.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      HeadquarterEntity,
      HeadquarterBusinessHourEntity,
      HeadquarterClosureEntity,
      StaffHeadquarterEntity,
    ]),
  ],
  controllers: [HeadquartersController],
  providers: [
    HeadquarterRepository,
    HeadquarterClosureRepository,
    GetHeadquartersService,
    GetHeadquarterByIdService,
    CreateHeadquarterService,
    UpdateHeadquarterService,
    DeleteHeadquarterService,
    GetHeadquarterClosuresService,
    CreateHeadquarterClosureService,
    DeleteHeadquarterClosureService,
  ],
  exports: [
    GetHeadquartersService,
    GetHeadquarterByIdService,
    CreateHeadquarterService,
    UpdateHeadquarterService,
    DeleteHeadquarterService,
    GetHeadquarterClosuresService,
    CreateHeadquarterClosureService,
    DeleteHeadquarterClosureService,
  ],
})
export class HeadquartersModule {}
