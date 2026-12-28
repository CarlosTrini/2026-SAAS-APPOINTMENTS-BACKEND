import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter.js';
import type { EnvConfig } from '@config/env.schema.js';
import { SWAGGER_PATH, setupSwagger } from '@config/swagger.config.js';
import { AppModule } from './app.module.js';

// Inicializa la aplicación NestJS con seguridad (Helmet, CORS, cookies), validación global, filtro de errores y Swagger.
async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService<EnvConfig, true>);
  const port = configService.get('PORT', { infer: true });
  const frontendUrl = configService.get('FRONTEND_URL', { infer: true });

  app.setGlobalPrefix('api/v1');

  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: frontendUrl,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  setupSwagger(app);

  await app.listen(port);
  logger.log(`Application running on http://localhost:${String(port)}/api/v1`);
  logger.log(
    `Swagger documentation available at http://localhost:${String(port)}/${SWAGGER_PATH}`,
  );
}

await bootstrap();
