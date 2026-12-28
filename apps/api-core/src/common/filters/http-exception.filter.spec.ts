import { BadRequestException, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

function hostFor(request: { method: string; path?: string; url: string }) {
  const response = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('HttpExceptionFilter', () => {
  const logger = { error: jest.fn() };
  const filter = new HttpExceptionFilter(logger as never);

  beforeEach(() => logger.error.mockClear());

  it('returns a client error message and validation issues below 500', () => {
    const { host, response } = hostFor({ method: 'POST', path: '/api/v1/public/bookings', url: '/api/v1/public/bookings' });
    filter.catch(new BadRequestException({ message: 'Request failed validation', errors: [{ path: 'email' }] }), host);
    expect(response.statusCode).toBe(400);
    expect(response.body).toMatchObject({
      statusCode: 400,
      path: '/api/v1/public/bookings',
      method: 'POST',
      message: 'Request failed validation',
      errors: [{ path: 'email' }],
    });
  });

  it('uses a string exception body as the message', () => {
    const { host, response } = hostFor({ method: 'GET', url: '/api/v1/missing?x=1' });
    filter.catch(new HttpException('Gone', HttpStatus.GONE), host);
    expect(response.statusCode).toBe(410);
    expect((response.body as { message: string; path: string }).message).toBe('Gone');
    expect((response.body as { path: string }).path).toBe('/api/v1/missing');
  });

  it('hides the real message of a server error', () => {
    const { host, response } = hostFor({ method: 'GET', path: '/api/v1/site', url: '/api/v1/site' });
    filter.catch(new HttpException('database password leaked', HttpStatus.INTERNAL_SERVER_ERROR), host);
    expect(response.statusCode).toBe(500);
    expect((response.body as { message: string }).message).toBe('Internal server error');
    expect(response.body).not.toHaveProperty('errors');
  });

  it('turns an unexpected throw into a generic 500', () => {
    const { host, response } = hostFor({ method: 'GET', path: '/api/v1/rooms', url: '/api/v1/rooms' });
    filter.catch(new Error('relation rooms does not exist'), host);
    expect(response.statusCode).toBe(500);
    expect((response.body as { message: string }).message).toBe('Internal server error');
    expect(logger.error).toHaveBeenCalled();
  });

  it('returns 404 for a missing resource', () => {
    const { host, response } = hostFor({ method: 'GET', path: '/api/v1/account/bookings/nope', url: '/api/v1/account/bookings/nope' });
    filter.catch(new NotFoundException('Booking not found'), host);
    expect(response.statusCode).toBe(404);
    expect((response.body as { message: string }).message).toBe('Booking not found');
  });
});
