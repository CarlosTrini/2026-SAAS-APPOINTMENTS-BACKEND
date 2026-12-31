import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { createDatabaseConfig } from '@config/database.config.js';
import { type EnvConfig, validateEnv } from '@config/env.schema.js';
import { AppointmentsModule } from '@modules/appointments/appointments.module.js';
import { AuthModule } from '@modules/auth/auth.module.js';
import { ClientsModule } from '@modules/clients/clients.module.js';
import { DashboardModule } from '@modules/dashboard/dashboard.module.js';
import { HeadquartersModule } from '@modules/headquarters/headquarters.module.js';
import { HealthModule } from '@modules/health/health.module.js';
import { OrganizationsModule } from '@modules/organizations/organizations.module.js';
import { ProfileModule } from '@modules/profile/profile.module.js';
import { ServicesModule } from '@modules/services/services.module.js';
import { StaffModule } from '@modules/staff/staff.module.js';
import { ImagesModule } from '@modules/s3Services/s3services.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: '.env'
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => [
        {
          ttl: configService.get('THROTTLE_TTL', { infer: true }),
          limit: configService.get('THROTTLE_LIMIT', { infer: true }),
        },
      ],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) =>
        createDatabaseConfig(configService),
    }),
    HealthModule,
    AuthModule,
    OrganizationsModule,
    HeadquartersModule,
    StaffModule,
    ImagesModule,
    ProfileModule,
    ServicesModule,
    ClientsModule,
    AppointmentsModule,
    DashboardModule,
  ],
})
export class AppModule { }
