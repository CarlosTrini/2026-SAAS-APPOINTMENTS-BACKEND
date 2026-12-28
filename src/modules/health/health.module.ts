import { Module } from '@nestjs/common';
import { HealthController } from './controllers/health.controller.js';
import { CheckHealthService } from './services/check-health.service.js';

@Module({
  controllers: [HealthController],
  providers: [CheckHealthService],
  exports: [CheckHealthService],
})
export class HealthModule {}
