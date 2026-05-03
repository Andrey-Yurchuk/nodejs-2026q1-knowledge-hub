import { describe, it, expect, vi, beforeEach } from 'vitest';
import { of } from 'rxjs';
import { lastValueFrom } from 'rxjs';
import type { AppLoggerService } from '../logging/app-logger.service';
import { LoggingInterceptor } from './logging.interceptor';

describe('LoggingInterceptor', () => {
  let logger: { log: ReturnType<typeof vi.fn> };
  let interceptor: LoggingInterceptor;

  beforeEach(() => {
    logger = { log: vi.fn() };
    interceptor = new LoggingInterceptor(logger as unknown as AppLoggerService);
  });

  it('logs incoming request and outgoing response with status and duration', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          url: '/auth/login',
          originalUrl: '/auth/login',
          query: { x: '1' },
          body: { login: 'a', password: 'secret' },
        }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as import('@nestjs/common').ExecutionContext;

    await lastValueFrom(
      interceptor.intercept(context, { handle: () => of({ ok: true }) }),
    );

    const calls = logger.log.mock.calls.map((c) => String(c[0]));
    expect(
      calls.some((m) => m.includes('Incoming') && m.includes('POST')),
    ).toBe(true);
    expect(
      calls.some((m) => m.includes('Outgoing') && m.includes('status=200')),
    ).toBe(true);
    expect(calls.some((m) => m.includes('[REDACTED]'))).toBe(true);
  });

  it('uses req.url when originalUrl is absent', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'GET',
          url: '/articles',
          query: {},
          body: {},
        }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as import('@nestjs/common').ExecutionContext;

    await lastValueFrom(
      interceptor.intercept(context, { handle: () => of({}) }),
    );

    const calls = logger.log.mock.calls.map((c) => String(c[0]));
    expect(calls.some((m) => m.includes('/articles'))).toBe(true);
    expect(calls.some((m) => m.includes('Outgoing'))).toBe(true);
  });
});
