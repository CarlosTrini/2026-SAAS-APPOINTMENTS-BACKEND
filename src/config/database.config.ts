import { ConfigService } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import type { EnvConfig } from './env.schema.js';

// Construye la configuración de TypeORM para MySQL 8.0+ en UTF-8, zona horaria UTC y sin synchronize automático.
export function createDatabaseConfig(
  configService: ConfigService<EnvConfig, true>,
): TypeOrmModuleOptions {
  const nodeEnv = configService.get('NODE_ENV', { infer: true });

  return {
    type: 'mysql',
    host: configService.get('DB_HOST', { infer: true }),
    port: configService.get('DB_PORT', { infer: true }),
    username: configService.get('DB_USER', { infer: true }),
    password: configService.get('DB_PASSWORD', { infer: true }),
    database: configService.get('DB_NAME', { infer: true }),
    charset: 'utf8mb4',
    timezone: 'Z',
    synchronize: false,
    autoLoadEntities: true,
    logging: nodeEnv === 'development' ? ['error', 'warn'] : ['error'],
  };
}
