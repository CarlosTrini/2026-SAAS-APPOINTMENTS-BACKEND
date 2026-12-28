import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

export interface HttpErrorResponseBody {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path: string;
}

interface MysqlDriverErrorLike {
  code?: unknown;
  errno?: unknown;
}

interface MappedDatabaseError {
  statusCode: number;
  error: string;
  message: string;
  driverCode: string;
}

// Traduce errores nativos de MySQL (duplicados, FK, check constraints) a respuestas HTTP limpias sin exponer SQL.
function mapMysqlError(exception: unknown): MappedDatabaseError | null {
  let driverError: MysqlDriverErrorLike | undefined;

  if (exception instanceof QueryFailedError) {
    driverError = exception.driverError as MysqlDriverErrorLike | undefined;
  } else if (typeof exception === 'object' && exception !== null) {
    const record = exception as Record<string, unknown>;
    if (
      typeof record.driverError === 'object' &&
      record.driverError !== null
    ) {
      driverError = record.driverError as MysqlDriverErrorLike;
    } else if (record.code !== undefined || record.errno !== undefined) {
      driverError = record as MysqlDriverErrorLike;
    }
  }

  if (!driverError) {
    return null;
  }

  const code = typeof driverError.code === 'string' ? driverError.code : '';
  const errno =
    typeof driverError.errno === 'number' ? driverError.errno : undefined;

  if (code === 'ER_DUP_ENTRY' || errno === 1062) {
    return {
      statusCode: HttpStatus.CONFLICT,
      error: 'Conflict',
      message: 'Ya existe un registro con el valor único proporcionado',
      driverCode: code || '1062',
    };
  }

  if (code === 'ER_NO_REFERENCED_ROW_2' || errno === 1452) {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'Bad Request',
      message: 'El recurso referenciado no existe',
      driverCode: code || '1452',
    };
  }

  if (code === 'ER_ROW_IS_REFERENCED_2' || errno === 1451) {
    return {
      statusCode: HttpStatus.CONFLICT,
      error: 'Conflict',
      message:
        'No se puede eliminar el recurso porque está siendo utilizado por otros registros',
      driverCode: code || '1451',
    };
  }

  if (code === 'ER_CHECK_CONSTRAINT_VIOLATED' || errno === 3819) {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'Bad Request',
      message: 'Los datos enviados incumplen una restricción de integridad',
      driverCode: code || '3819',
    };
  }

  return null;
}

// Filtro global que estandariza todas las respuestas de error HTTP y errores de base de datos en un formato uniforme.
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message: string | string[] = 'Error interno del servidor';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = exception.name;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resObj = exceptionResponse as Record<string, unknown>;
        if (typeof resObj.error === 'string') {
          error = resObj.error;
        } else {
          error = exception.name;
        }

        if (
          typeof resObj.message === 'string' ||
          Array.isArray(resObj.message)
        ) {
          message = resObj.message as string | string[];
        } else {
          message = exception.message;
        }
      }
    } else {
      const dbError = mapMysqlError(exception);
      if (dbError) {
        statusCode = dbError.statusCode;
        error = dbError.error;
        message = dbError.message;
        this.logger.warn(
          `Database error (${dbError.driverCode}) on ${request.method} ${request.url}: ${dbError.message}`,
        );
      } else if (exception instanceof Error) {
        this.logger.error(
          `Unhandled exception on ${request.method} ${request.url}: ${exception.message}`,
          exception.stack,
        );
      } else {
        this.logger.error(
          `Unhandled non-Error exception on ${request.method} ${request.url}: ${String(exception)}`,
        );
      }
    }

    if (statusCode >= 500 && exception instanceof HttpException) {
      this.logger.error(
        `HTTP ${String(statusCode)} on ${request.method} ${request.url}: ${JSON.stringify(message)}`,
        exception.stack,
      );
    } else if (
      statusCode >= 400 &&
      statusCode < 500 &&
      exception instanceof HttpException
    ) {
      this.logger.warn(
        `HTTP ${String(statusCode)} on ${request.method} ${request.url}: ${JSON.stringify(message)}`,
      );
    }

    const body: HttpErrorResponseBody = {
      statusCode,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(statusCode).json(body);
  }
}
