import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, type JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { EnvConfig } from '@config/env.schema.js';
import { HeadquarterBusinessHourEntity } from '@modules/headquarters/entities/headquarter-business-hour.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { RoleEntity } from '@modules/staff/entities/role.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffWorkingHourEntity } from '@modules/staff/entities/staff-working-hour.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { AuthController } from './controllers/auth.controller.js';
import { AuthStaffRepository } from './repositories/auth-staff.repository.js';
import { ForgotPasswordService } from './services/forgot-password.service.js';
import { LoginService } from './services/login.service.js';
import { LogoutService } from './services/logout.service.js';
import { RegisterOrganizationService } from './services/register-organization.service.js';
import { ResetPasswordService } from './services/reset-password.service.js';
import { VerifyEmailService } from './services/verify-email.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => ({
        secret: configService.get('JWT_SECRET', { infer: true }),
        signOptions: {
          expiresIn: configService.get('JWT_EXPIRES_IN', {
            infer: true,
          }) as JwtSignOptions['expiresIn'],
        },
      }),
    }),
    TypeOrmModule.forFeature([
      OrganizationEntity,
      HeadquarterEntity,
      HeadquarterBusinessHourEntity,
      RoleEntity,
      StaffEntity,
      StaffHeadquarterEntity,
      StaffWorkingHourEntity,
    ]),
  ],
  controllers: [AuthController],
  providers: [
    JwtStrategy,
    AuthStaffRepository,
    LoginService,
    LogoutService,
    RegisterOrganizationService,
    ForgotPasswordService,
    ResetPasswordService,
    VerifyEmailService,
  ],
  exports: [
    LoginService,
    LogoutService,
    RegisterOrganizationService,
    ForgotPasswordService,
    ResetPasswordService,
    VerifyEmailService,
  ],
})
export class AuthModule {}
