import type { ArgumentsHost } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import {
  HttpExceptionFilter,
  type HttpErrorResponseBody,
} from '@common/filters/http-exception.filter.js';

describe('HttpExceptionFilter (unit — MySQL error mapping)', () => {
  const filter = new HttpExceptionFilter();

  const createMockHost = (url = '/api/v1/clients', method = 'POST') => {
    const jsonMock = vi.fn();
    const statusMock = vi.fn().mockReturnValue({ json: jsonMock });

    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock }),
        getRequest: () => ({ url, method }),
      }),
    } as unknown as ArgumentsHost;

    return { host, statusMock, jsonMock };
  };

  it.each([
    {
      name: 'ER_DUP_ENTRY (1062)',
      driverError: {
        code: 'ER_DUP_ENTRY',
        errno: 1062,
        sqlMessage: "Duplicate entry 'dup@clinica.com' for key 'staff.uq_staff_email'",
      },
      expectedStatus: 409,
      expectedError: 'Conflict',
    },
    {
      name: 'ER_NO_REFERENCED_ROW_2 (1452)',
      driverError: {
        code: 'ER_NO_REFERENCED_ROW_2',
        errno: 1452,
        sqlMessage: 'Cannot add or update a child row: a foreign key constraint fails',
      },
      expectedStatus: 400,
      expectedError: 'Bad Request',
    },
    {
      name: 'ER_ROW_IS_REFERENCED_2 (1451)',
      driverError: {
        code: 'ER_ROW_IS_REFERENCED_2',
        errno: 1451,
        sqlMessage: 'Cannot delete or update a parent row: a foreign key constraint fails',
      },
      expectedStatus: 409,
      expectedError: 'Conflict',
    },
    {
      name: 'ER_CHECK_CONSTRAINT_VIOLATED (3819)',
      driverError: {
        code: 'ER_CHECK_CONSTRAINT_VIOLATED',
        errno: 3819,
        sqlMessage: "Check constraint 'chk_services_duration' is violated",
      },
      expectedStatus: 400,
      expectedError: 'Bad Request',
    },
  ])(
    'maps $name to $expectedStatus $expectedError without leaking raw SQL or stack traces',
    ({ driverError, expectedStatus, expectedError }) => {
      const { host, statusMock, jsonMock } = createMockHost(
        '/api/v1/services',
        'POST',
      );
      const rawSql =
        'INSERT INTO services (organization_id, name, duration_minutes) VALUES (?, ?, ?)';
      const queryError = new QueryFailedError(
        rawSql,
        ['org-1', 'Test', 2],
        Object.assign(new Error(driverError.sqlMessage), driverError),
      );

      filter.catch(queryError, host);

      expect(statusMock).toHaveBeenCalledWith(expectedStatus);
      const body = jsonMock.mock.calls[0][0] as HttpErrorResponseBody;
      expect(body).toEqual({
        statusCode: expectedStatus,
        error: expectedError,
        message: expect.any(String),
        timestamp: expect.any(String),
        path: '/api/v1/services',
      });
      const serialized = JSON.stringify(body);
      expect(serialized).not.toContain('INSERT INTO');
      expect(serialized).not.toContain('sqlMessage');
      expect(serialized).not.toContain('chk_services_duration');
      expect(serialized).not.toContain('uq_staff_email');
    },
  );

  it('maps unknown Error to 500 Internal Server Error without leaking error details or stack', () => {
    const { host, statusMock, jsonMock } = createMockHost(
      '/api/v1/appointments',
      'GET',
    );
    const unexpected = new Error(
      'SELECT * FROM staff WHERE password_hash = secret',
    );

    filter.catch(unexpected, host);

    expect(statusMock).toHaveBeenCalledWith(500);
    const body = jsonMock.mock.calls[0][0] as HttpErrorResponseBody;
    expect(body).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Error interno del servidor',
      timestamp: expect.any(String),
      path: '/api/v1/appointments',
    });
    expect(JSON.stringify(body)).not.toContain('password_hash');
  });
});
