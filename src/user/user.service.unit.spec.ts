import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma, User } from '@prisma/client';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PasswordService } from '../auth/password.service';
import { UserRole } from '../common/enums/user-role.enum';
import { PrismaService } from '../database/prisma.service';
import { UserService } from './user.service';

function p2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('unique', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target: ['login'] },
  });
}

function mockUser(overrides: Partial<User> = {}): User {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    login: 'alice',
    password: 'hash',
    role: 'viewer',
    createdAt: new Date('2020-01-01'),
    updatedAt: new Date('2020-01-02'),
    ...overrides,
  } as User;
}

describe('UserService', () => {
  let service: UserService;
  let prisma: {
    user: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let passwords: {
    hash: ReturnType<typeof vi.fn>;
    verify: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        deleteMany: vi.fn(),
        delete: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: prisma.user,
        }),
      ),
    };
    passwords = {
      hash: vi.fn().mockResolvedValue('hashed-secret'),
      verify: vi.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: PrismaService, useValue: prisma },
        { provide: PasswordService, useValue: passwords },
      ],
    }).compile();

    service = moduleRef.get(UserService);
  });

  it('findAll maps users without password', async () => {
    const u = mockUser();
    prisma.user.findMany.mockResolvedValue([u]);
    const out = await service.findAll();
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual({
      id: u.id,
      login: u.login,
      role: UserRole.VIEWER,
      createdAt: u.createdAt.getTime(),
      updatedAt: u.updatedAt.getTime(),
    });
    expect(out[0]).not.toHaveProperty('password');
  });

  it('findOne throws when user missing', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.findOne('22222222-2222-4222-8222-222222222222'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('findOne returns public user', async () => {
    const u = mockUser({ role: 'admin' });
    prisma.user.findUnique.mockResolvedValue(u);
    const out = await service.findOne(u.id);
    expect(out.login).toBe('alice');
    expect(out).not.toHaveProperty('password');
    expect(out.role).toBe(UserRole.ADMIN);
  });

  it('create hashes password, assigns role, returns public shape', async () => {
    const u = mockUser({ password: 'hashed-secret' });
    prisma.user.create.mockResolvedValue(u);
    const out = await service.create({
      login: 'bob',
      password: 'plain',
      role: UserRole.EDITOR,
    });
    expect(passwords.hash).toHaveBeenCalledWith('plain');
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        login: 'bob',
        password: 'hashed-secret',
        role: 'editor',
      },
    });
    expect(out).not.toHaveProperty('password');
  });

  it('create uses default role viewer when omitted', async () => {
    const u = mockUser();
    prisma.user.create.mockResolvedValue(u);
    await service.create({ login: 'c', password: 'p' });
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: 'viewer' }),
      }),
    );
  });

  it('create retries after P2002 and succeeds', async () => {
    const u = mockUser();
    prisma.user.create.mockRejectedValueOnce(p2002()).mockResolvedValueOnce(u);
    prisma.user.deleteMany.mockResolvedValue({ count: 1 });
    const out = await service.create({ login: 'dup', password: 'x' });
    expect(prisma.user.deleteMany).toHaveBeenCalledWith({
      where: { login: 'dup' },
    });
    expect(out.id).toBe(u.id);
  });

  it('create throws ConflictException when duplicate persists', async () => {
    prisma.user.deleteMany.mockResolvedValue({ count: 1 });
    prisma.user.create
      .mockRejectedValueOnce(p2002())
      .mockRejectedValueOnce(p2002());
    await expect(
      service.create({ login: 'dup', password: 'x' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('create rethrows non-P2002 errors', async () => {
    const err = new Error('db down');
    prisma.user.create.mockRejectedValue(err);
    await expect(service.create({ login: 'a', password: 'b' })).rejects.toBe(
      err,
    );
  });

  it('create rethrows when retry after P2002 fails with non-duplicate error', async () => {
    const timeout = new Error('timeout');
    prisma.user.create
      .mockRejectedValueOnce(p2002())
      .mockRejectedValueOnce(timeout);
    prisma.user.deleteMany.mockResolvedValue({ count: 1 });
    await expect(service.create({ login: 'dup', password: 'x' })).rejects.toBe(
      timeout,
    );
  });

  it('updateUser throws when no fields', async () => {
    await expect(
      service.updateUser('11111111-1111-4111-8111-111111111111', {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updateUser throws when password fields incomplete', async () => {
    await expect(
      service.updateUser('11111111-1111-4111-8111-111111111111', {
        oldPassword: 'a',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updateUser throws when role and password together', async () => {
    await expect(
      service.updateUser('11111111-1111-4111-8111-111111111111', {
        role: UserRole.ADMIN,
        oldPassword: 'a',
        newPassword: 'b',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updateUser throws NotFound when user missing', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.updateUser('11111111-1111-4111-8111-111111111111', {
        role: UserRole.ADMIN,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('updateUser updates role', async () => {
    const u = mockUser();
    const updated = mockUser({ role: 'admin' });
    prisma.user.findUnique.mockResolvedValue(u);
    prisma.user.update.mockResolvedValue(updated);
    const out = await service.updateUser(u.id, { role: UserRole.ADMIN });
    expect(out.role).toBe(UserRole.ADMIN);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: u.id },
      data: { role: 'admin' },
    });
  });

  it('updateUser throws Forbidden when password mismatch', async () => {
    const u = mockUser();
    prisma.user.findUnique.mockResolvedValue(u);
    passwords.verify.mockResolvedValue(false);
    await expect(
      service.updateUser(u.id, {
        oldPassword: 'wrong',
        newPassword: 'new1',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('updateUser updates password when verify ok', async () => {
    const u = mockUser();
    const updated = mockUser({ password: 'new-hash' });
    prisma.user.findUnique.mockResolvedValue(u);
    passwords.verify.mockResolvedValue(true);
    passwords.hash.mockResolvedValue('new-hash');
    prisma.user.update.mockResolvedValue(updated);
    const out = await service.updateUser(u.id, {
      oldPassword: 'old',
      newPassword: 'new-plain',
    });
    expect(passwords.verify).toHaveBeenCalledWith('old', u.password);
    expect(passwords.hash).toHaveBeenCalledWith('new-plain');
    expect(out).not.toHaveProperty('password');
  });

  it('remove throws when user missing', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.remove('11111111-1111-4111-8111-111111111111'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('remove deletes user in transaction', async () => {
    const u = mockUser();
    prisma.user.findUnique.mockResolvedValue(u);
    prisma.user.delete.mockResolvedValue(u);
    await service.remove(u.id);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: u.id } });
  });
});
