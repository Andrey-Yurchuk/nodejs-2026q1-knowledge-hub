import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { PasswordService } from './password.service';
import { PrismaService } from '../database/prisma.service';
import { E2E_AUTH_ADMIN_LOGIN } from '../common/utils/signup-default-role.util';

const mockJwt = vi.hoisted(() => ({
  sign: vi.fn(() => 'signed-refresh'),
  verify: vi.fn(() => ({
    userId: '11111111-1111-4111-8111-111111111111',
    login: 'u1',
    role: 'viewer',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })),
}));

vi.mock('jsonwebtoken', async (importOriginal) => {
  const original = await importOriginal<typeof import('jsonwebtoken')>();
  return {
    ...original,
    sign: mockJwt.sign,
    verify: mockJwt.verify,
    TokenExpiredError: original.TokenExpiredError,
    JsonWebTokenError: original.JsonWebTokenError,
  };
});

import { AuthService } from './auth.service';

function p2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('unique', {
    code: 'P2002',
    clientVersion: 'test',
    meta: {},
  });
}

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
    revokedRefreshToken: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };
  let jwtService: { sign: ReturnType<typeof vi.fn> };
  let config: { get: ReturnType<typeof vi.fn> };
  let passwords: {
    hash: ReturnType<typeof vi.fn>;
    verify: ReturnType<typeof vi.fn>;
  };

  const publicUser = {
    id: '11111111-1111-4111-8111-111111111111',
    login: 'u1',
    role: 'viewer',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    mockJwt.sign.mockReturnValue('signed-refresh');
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    jwtService = { sign: vi.fn().mockReturnValue('access-token') };
    config = {
      get: vi.fn((key: string) => {
        if (key === 'JWT_SECRET_REFRESH_KEY' || key === 'JWT_REFRESH_SECRET') {
          return 'refresh-secret';
        }
        if (key === 'JWT_REFRESH_TTL' || key === 'TOKEN_REFRESH_EXPIRE_TIME') {
          return '7d';
        }
        return undefined;
      }),
    };
    passwords = {
      hash: vi.fn().mockResolvedValue('hash'),
      verify: vi.fn(),
    };

    prisma = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        count: vi.fn(),
      },
      $transaction: vi.fn(),
      revokedRefreshToken: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: config },
        { provide: PasswordService, useValue: passwords },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  it('signup creates user with hashed password', async () => {
    prisma.$transaction.mockImplementation(
      async (cb: (tx: unknown) => unknown) => {
        const tx = {
          user: {
            count: vi.fn().mockResolvedValue(1),
            create: vi.fn().mockResolvedValue(publicUser),
          },
        };
        return cb(tx);
      },
    );
    const out = await service.signup({ login: 'new', password: 'secret' });
    expect(passwords.hash).toHaveBeenCalledWith('secret');
    expect(out.login).toBe('u1');
    expect(out).not.toHaveProperty('password');
  });

  it('signup assigns admin when login is E2E auth admin', async () => {
    prisma.$transaction.mockImplementation(
      async (cb: (tx: unknown) => unknown) => {
        const tx = {
          user: {
            count: vi.fn().mockResolvedValue(99),
            create: vi.fn().mockImplementation(async ({ data }) => {
              expect(data.role).toBe('admin');
              return { ...publicUser, login: data.login, role: 'admin' };
            }),
          },
        };
        return cb(tx);
      },
    );
    await service.signup({ login: E2E_AUTH_ADMIN_LOGIN, password: 'p' });
  });

  it('signup throws BadRequest on duplicate login', async () => {
    prisma.$transaction.mockRejectedValue(p2002());
    await expect(
      service.signup({ login: 'dup', password: 'p' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('signup rethrows unexpected errors from transaction', async () => {
    const boom = new Error('db unavailable');
    prisma.$transaction.mockRejectedValue(boom);
    await expect(service.signup({ login: 'x', password: 'y' })).rejects.toBe(
      boom,
    );
  });

  it('login throws when user not found', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.login({ login: 'x', password: 'y' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('login throws when password invalid', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...publicUser,
      password: 'stored',
    });
    passwords.verify.mockResolvedValue(false);
    await expect(
      service.login({ login: 'u1', password: 'wrong' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('login returns access and refresh tokens', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...publicUser,
      password: 'stored',
    });
    passwords.verify.mockResolvedValue(true);
    const out = await service.login({ login: 'u1', password: 'ok' });
    expect(jwtService.sign).toHaveBeenCalled();
    expect(mockJwt.sign).toHaveBeenCalled();
    expect(out.accessToken).toBe('access-token');
    expect(out.refreshToken).toBe('signed-refresh');
  });

  it('refresh throws when token missing', async () => {
    await expect(service.refresh({ refreshToken: '' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      service.refresh({} as { refreshToken?: string }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refresh maps TokenExpiredError from verify to Forbidden', async () => {
    const { TokenExpiredError } = await import('jsonwebtoken');
    mockJwt.verify.mockImplementation(() => {
      throw new TokenExpiredError('jwt expired', new Date());
    });
    await expect(
      service.refresh({ refreshToken: 'exp' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refresh maps JsonWebTokenError from verify to Forbidden', async () => {
    const { JsonWebTokenError } = await import('jsonwebtoken');
    mockJwt.verify.mockImplementation(() => {
      throw new JsonWebTokenError('invalid');
    });
    await expect(
      service.refresh({ refreshToken: 'bad' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refresh throws when decoded payload has non-numeric exp (invalid token)', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: 'not-a-number' as unknown as number,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    await expect(
      service.refresh({ refreshToken: 'any' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refresh throws when decoded payload missing userId', async () => {
    mockJwt.verify.mockReturnValue({
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    await expect(
      service.refresh({ refreshToken: 'any' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refresh throws when token revoked', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue({ tokenHash: 'x' });
    await expect(
      service.refresh({ refreshToken: 'tok' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refresh throws when user missing or login mismatch', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.refresh({ refreshToken: 'tok' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refresh throws when stored user login differs from payload', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({
      ...publicUser,
      login: 'other',
      password: 'h',
    });
    await expect(
      service.refresh({ refreshToken: 'tok' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refresh succeeds and rotates tokens', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({
      ...publicUser,
      password: 'h',
    });
    const out = await service.refresh({ refreshToken: 'valid' });
    expect(out.accessToken).toBe('access-token');
    expect(out.refreshToken).toBe('signed-refresh');
  });

  it('logout throws when refresh token missing', async () => {
    await expect(service.logout({ refreshToken: '' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('logout succeeds and records revocation', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    prisma.revokedRefreshToken.create.mockResolvedValue({});
    const out = await service.logout({ refreshToken: 'r' });
    expect(out).toEqual({ success: true });
    expect(prisma.revokedRefreshToken.create).toHaveBeenCalled();
  });

  it('logout succeeds when revocation already exists', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    prisma.revokedRefreshToken.create.mockRejectedValue(p2002());
    const out = await service.logout({ refreshToken: 'r' });
    expect(out).toEqual({ success: true });
  });

  it('logout rethrows when revocation create fails unexpectedly', async () => {
    mockJwt.verify.mockReturnValue({
      userId: publicUser.id,
      login: publicUser.login,
      role: publicUser.role,
      exp: Math.floor(Date.now() / 1000) + 100,
    });
    prisma.revokedRefreshToken.findUnique.mockResolvedValue(null);
    const dbErr = new Error('connection lost');
    prisma.revokedRefreshToken.create.mockRejectedValue(dbErr);
    await expect(service.logout({ refreshToken: 'r' })).rejects.toBe(dbErr);
  });
});
