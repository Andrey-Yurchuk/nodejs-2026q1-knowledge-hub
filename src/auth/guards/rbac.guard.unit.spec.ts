import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PrismaService } from '../../database/prisma.service';
import { RbacGuard } from './rbac.guard';

function exec(
  guard: RbacGuard,
  req: {
    path: string;
    method: string;
    user?: { userId: string; login: string; role: string };
    body?: Record<string, unknown>;
  },
) {
  const request = { ...req, path: req.path, method: req.method };
  return guard.canActivate({
    switchToHttp: () => ({ getRequest: () => request }),
  } as import('@nestjs/common').ExecutionContext);
}

describe('RbacGuard', () => {
  let guard: RbacGuard;
  let prisma: {
    article: { findUnique: ReturnType<typeof vi.fn> };
    comment: { findUnique: ReturnType<typeof vi.fn> };
  };

  beforeEach(async () => {
    prisma = {
      article: { findUnique: vi.fn() },
      comment: { findUnique: vi.fn() },
    };
    const moduleRef = await Test.createTestingModule({
      providers: [RbacGuard, { provide: PrismaService, useValue: prisma }],
    }).compile();
    guard = moduleRef.get(RbacGuard);
  });

  it('allows GET on protected path for viewer', async () => {
    await expect(
      exec(guard, {
        path: '/article',
        method: 'GET',
        user: { userId: '1', login: 'v', role: 'viewer' },
      }),
    ).resolves.toBe(true);
  });

  it('allows public auth path without user', async () => {
    await expect(
      exec(guard, { path: '/auth/login', method: 'POST' }),
    ).resolves.toBe(true);
  });

  it('allows missing user (delegated to other guards)', async () => {
    await expect(
      exec(guard, { path: '/article', method: 'POST' }),
    ).resolves.toBe(true);
  });

  it('forbids non-admin POST /category', async () => {
    await expect(
      exec(guard, {
        path: '/category',
        method: 'POST',
        user: { userId: '1', login: 'e', role: 'editor' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forbids editor POST /user', async () => {
    await expect(
      exec(guard, {
        path: '/user',
        method: 'POST',
        user: { userId: '1', login: 'e', role: 'editor' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forbids editor mutation under /user/:id', async () => {
    await expect(
      exec(guard, {
        path: '/user/11111111-1111-4111-8111-111111111111',
        method: 'DELETE',
        user: { userId: '1', login: 'e', role: 'editor' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows admin POST /category', async () => {
    await expect(
      exec(guard, {
        path: '/category',
        method: 'POST',
        user: { userId: '1', login: 'a', role: 'admin' },
      }),
    ).resolves.toBe(true);
  });

  it('forbids viewer POST /article', async () => {
    await expect(
      exec(guard, {
        path: '/article',
        method: 'POST',
        user: { userId: '1', login: 'v', role: 'viewer' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forbids editor POST /article when authorId not self', async () => {
    await expect(
      exec(guard, {
        path: '/article',
        method: 'POST',
        user: {
          userId: '11111111-1111-4111-8111-111111111111',
          login: 'e',
          role: 'editor',
        },
        body: { authorId: '22222222-2222-4222-8222-222222222222' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows editor POST /article when authorId is self', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    await expect(
      exec(guard, {
        path: '/article',
        method: 'POST',
        user: { userId: id, login: 'e', role: 'editor' },
        body: { authorId: id },
      }),
    ).resolves.toBe(true);
  });

  it('forbids editor DELETE /article/:id', async () => {
    await expect(
      exec(guard, {
        path: '/article/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        method: 'DELETE',
        user: { userId: '1', login: 'e', role: 'editor' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forbids editor PUT /article/:id when not author', async () => {
    prisma.article.findUnique.mockResolvedValue({
      authorId: 'other-user-id-here-000000000000',
    });
    await expect(
      exec(guard, {
        path: '/article/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        method: 'PUT',
        user: {
          userId: '11111111-1111-4111-8111-111111111111',
          login: 'e',
          role: 'editor',
        },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows editor PUT /article/:id when author matches', async () => {
    const uid = '11111111-1111-4111-8111-111111111111';
    prisma.article.findUnique.mockResolvedValue({ authorId: uid });
    await expect(
      exec(guard, {
        path: '/article/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        method: 'PUT',
        user: { userId: uid, login: 'e', role: 'editor' },
      }),
    ).resolves.toBe(true);
  });

  it('forbids viewer POST /comment', async () => {
    await expect(
      exec(guard, {
        path: '/comment',
        method: 'POST',
        user: { userId: '1', login: 'v', role: 'viewer' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows moderator POST /comment without editor checks', async () => {
    await expect(
      exec(guard, {
        path: '/comment',
        method: 'POST',
        user: { userId: '1', login: 'm', role: 'moderator' },
        body: { authorId: '22222222-2222-4222-8222-222222222222' },
      }),
    ).resolves.toBe(true);
  });

  it('forbids editor POST /comment when authorId not self', async () => {
    await expect(
      exec(guard, {
        path: '/comment',
        method: 'POST',
        user: {
          userId: '11111111-1111-4111-8111-111111111111',
          login: 'e',
          role: 'editor',
        },
        body: { authorId: '22222222-2222-4222-8222-222222222222' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows DELETE /comment without id segment (no-op)', async () => {
    await expect(
      exec(guard, {
        path: '/comment',
        method: 'DELETE',
        user: {
          userId: '11111111-1111-4111-8111-111111111111',
          login: 'e',
          role: 'editor',
        },
      }),
    ).resolves.toBe(true);
    expect(prisma.comment.findUnique).not.toHaveBeenCalled();
  });

  it('forbids editor DELETE /comment/:id when not author', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      authorId: '22222222-2222-4222-8222-222222222222',
    });
    await expect(
      exec(guard, {
        path: '/comment/cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        method: 'DELETE',
        user: {
          userId: '11111111-1111-4111-8111-111111111111',
          login: 'e',
          role: 'editor',
        },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forbids editor DELETE /comment/:id when comment missing', async () => {
    prisma.comment.findUnique.mockResolvedValue(null);
    await expect(
      exec(guard, {
        path: '/comment/cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        method: 'DELETE',
        user: {
          userId: '11111111-1111-4111-8111-111111111111',
          login: 'e',
          role: 'editor',
        },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows editor DELETE /comment/:id when author matches', async () => {
    const uid = '11111111-1111-4111-8111-111111111111';
    prisma.comment.findUnique.mockResolvedValue({ authorId: uid });
    await expect(
      exec(guard, {
        path: '/comment/cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        method: 'DELETE',
        user: { userId: uid, login: 'e', role: 'editor' },
      }),
    ).resolves.toBe(true);
  });

  it('allows editor POST /comment when authorId is self', async () => {
    const uid = '11111111-1111-4111-8111-111111111111';
    await expect(
      exec(guard, {
        path: '/comment',
        method: 'POST',
        user: { userId: uid, login: 'e', role: 'editor' },
        body: { authorId: uid },
      }),
    ).resolves.toBe(true);
  });

  it('allows admin POST /article without author check failure', async () => {
    await expect(
      exec(guard, {
        path: '/article',
        method: 'POST',
        user: { userId: '1', login: 'a', role: 'admin' },
        body: { authorId: '22222222-2222-4222-8222-222222222222' },
      }),
    ).resolves.toBe(true);
  });

  it('allows moderator role on POST /article (no explicit deny)', async () => {
    await expect(
      exec(guard, {
        path: '/article',
        method: 'POST',
        user: { userId: '1', login: 'm', role: 'moderator' },
        body: { authorId: '22222222-2222-4222-8222-222222222222' },
      }),
    ).resolves.toBe(true);
  });

  it('allows non-article non-comment mutation when no rule applies', async () => {
    await expect(
      exec(guard, {
        path: '/other',
        method: 'POST',
        user: { userId: '1', login: 'e', role: 'editor' },
      }),
    ).resolves.toBe(true);
  });

  it('allows editor PUT /article with path that has no single-id match', async () => {
    await expect(
      exec(guard, {
        path: '/article/extra/segment',
        method: 'PUT',
        user: {
          userId: '11111111-1111-4111-8111-111111111111',
          login: 'e',
          role: 'editor',
        },
      }),
    ).resolves.toBe(true);
    expect(prisma.article.findUnique).not.toHaveBeenCalled();
  });
});
