import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, type JwtSignOptions } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { EnvConfig } from '@config/env.schema.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { RoleEntity } from '@modules/staff/entities/role.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { ProfileController } from './controllers/profile.controller.js';
import { ProfileRepository } from './repositories/profile.repository.js';
import { GetMyProfileService } from './services/get-my-profile.service.js';
import { RequestEmailVerificationService } from './services/request-email-verification.service.js';
import { UpdateMyAvatarService } from './services/update-my-avatar.service.js';
import { UpdateMyProfileService } from './services/update-my-profile.service.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => ({
        secret: configService.get('JWT_SECRET', { infer: true }),
        signOptions: {
          expiresIn: configService.get('JWT_ACTION_EXPIRES_IN', {
            infer: true,
          }) as JwtSignOptions['expiresIn'],
        },
      }),
    }),
    TypeOrmModule.forFeature([
      StaffEntity,
      RoleEntity,
      OrganizationEntity,
      HeadquarterEntity,
      StaffHeadquarterEntity,
    ]),
  ],
  controllers: [ProfileController],
  providers: [
    ProfileRepository,
    GetMyProfileService,
    UpdateMyProfileService,
    RequestEmailVerificationService,
    UpdateMyAvatarService,
  ],
  exports: [
    GetMyProfileService,
    UpdateMyProfileService,
    RequestEmailVerificationService,
    UpdateMyAvatarService,
  ],
})
export class ProfileModule {}
