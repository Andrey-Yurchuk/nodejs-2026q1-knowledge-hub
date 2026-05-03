import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { TokenExpiredError } from 'jsonwebtoken';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard';

function ctx(req: {
  path: string;
  headers?: Record<string, string | undefined>;
}) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        path: req.path,
        headers: req.headers ?? {},
      }),
    }),
  } as import('@nestjs/common').ExecutionContext;
}

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwt: { verify: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    jwt = { verify: vi.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [JwtAuthGuard, { provide: JwtService, useValue: jwt }],
    }).compile();
    guard = moduleRef.get(JwtAuthGuard);
  });

  it('allows public /auth/login without token', () => {
    expect(guard.canActivate(ctx({ path: '/auth/login', headers: {} }))).toBe(
      true,
    );
  });

  it('throws when Authorization header missing', () => {
    expect(() =>
      guard.canActivate(ctx({ path: '/user', headers: {} })),
    ).toThrow(UnauthorizedException);
  });

  it('throws when Bearer token empty', () => {
    expect(() =>
      guard.canActivate(
        ctx({ path: '/user', headers: { authorization: 'Bearer ' } }),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('throws when Bearer prefix wrong', () => {
    expect(() =>
      guard.canActivate(
        ctx({ path: '/user', headers: { authorization: 'Token abc' } }),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('attaches user and returns true for valid token', () => {
    jwt.verify.mockReturnValue({
      userId: '11111111-1111-4111-8111-111111111111',
      login: 'a',
      role: 'viewer',
    });
    const req: Record<string, unknown> = {
      path: '/user',
      headers: { authorization: 'Bearer good.token' },
    };
    const ok = guard.canActivate({
      switchToHttp: () => ({ getRequest: () => req }),
    } as import('@nestjs/common').ExecutionContext);
    expect(ok).toBe(true);
    expect(req.user).toEqual({
      userId: '11111111-1111-4111-8111-111111111111',
      login: 'a',
      role: 'viewer',
    });
  });

  it('throws when payload missing userId', () => {
    jwt.verify.mockReturnValue({ login: 'a', role: 'viewer' });
    expect(() =>
      guard.canActivate(
        ctx({
          path: '/user',
          headers: { authorization: 'Bearer x' },
        }),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('throws when userId is not a string', () => {
    jwt.verify.mockReturnValue({
      userId: 123,
      login: 'a',
      role: 'viewer',
    });
    expect(() =>
      guard.canActivate(
        ctx({
          path: '/user',
          headers: { authorization: 'Bearer x' },
        }),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('maps TokenExpiredError to UnauthorizedException', () => {
    jwt.verify.mockImplementation(() => {
      throw new TokenExpiredError('exp', new Date());
    });
    expect(() =>
      guard.canActivate(
        ctx({
          path: '/user',
          headers: { authorization: 'Bearer x' },
        }),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('maps unknown verify errors to invalid access token', () => {
    jwt.verify.mockImplementation(() => {
      throw new Error('sig');
    });
    expect(() =>
      guard.canActivate(
        ctx({
          path: '/user',
          headers: { authorization: 'Bearer x' },
        }),
      ),
    ).toThrow(UnauthorizedException);
  });
});
