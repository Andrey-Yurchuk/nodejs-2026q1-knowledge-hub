import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ArticleStatus } from '../common/enums/article-status.enum';
import { PrismaService } from '../database/prisma.service';
import { ArticleService } from './article.service';

const articleId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function row(
  overrides: Partial<{
    id: string;
    title: string;
    status: string;
    authorId: string | null;
    categoryId: string | null;
    tags: { name: string }[];
  }> = {},
) {
  return {
    id: articleId,
    title: 'T',
    content: 'C',
    status: 'draft',
    authorId: null,
    categoryId: null,
    createdAt: new Date('2020-01-01'),
    updatedAt: new Date('2020-01-02'),
    tags: [{ name: 'js' }],
    ...overrides,
  };
}

describe('ArticleService', () => {
  let service: ArticleService;
  let prisma: {
    article: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    user: { findUnique: ReturnType<typeof vi.fn> };
    category: { findUnique: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    prisma = {
      article: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      user: { findUnique: vi.fn() },
      category: { findUnique: vi.fn() },
      $transaction: vi.fn(async (cb: (tx: typeof prisma) => unknown) =>
        cb(prisma),
      ),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [ArticleService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = moduleRef.get(ArticleService);
  });

  it('findAll applies status filter', async () => {
    prisma.article.findMany.mockResolvedValue([]);
    await service.findAll({ status: ArticleStatus.PUBLISHED });
    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'published' },
      }),
    );
  });

  it('findAll applies categoryId and tag filters', async () => {
    prisma.article.findMany.mockResolvedValue([]);
    const cat = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    await service.findAll({
      categoryId: cat,
      tag: 'node',
    });
    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          categoryId: cat,
          tags: { some: { name: 'node' } },
        },
      }),
    );
  });

  it('findAll returns stored shape without raw dates', async () => {
    prisma.article.findMany.mockResolvedValue([row()]);
    const out = await service.findAll({});
    expect(out[0]).toMatchObject({
      id: articleId,
      title: 'T',
      tags: ['js'],
      status: ArticleStatus.DRAFT,
      createdAt: new Date('2020-01-01').getTime(),
    });
  });

  it('findOne throws when missing', async () => {
    prisma.article.findUnique.mockResolvedValue(null);
    await expect(service.findOne(articleId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('create throws when authorId references missing user', async () => {
    const aid = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.create({
        title: 'x',
        content: 'y',
        authorId: aid,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('create throws when categoryId references missing category', async () => {
    const cid = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    prisma.category.findUnique.mockResolvedValue(null);
    await expect(
      service.create({
        title: 'x',
        content: 'y',
        categoryId: cid,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('create persists article with default draft status', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u' });
    prisma.category.findUnique.mockResolvedValue({ id: 'c' });
    prisma.article.create.mockResolvedValue(
      row({ status: 'draft', authorId: 'u', categoryId: 'c' }),
    );
    await service.create({
      title: 'x',
      content: 'y',
      authorId: '11111111-1111-4111-8111-111111111111',
      categoryId: '22222222-2222-4222-8222-222222222222',
      tags: ['a', 'b'],
    });
    expect(prisma.article.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'x',
          content: 'y',
          status: 'draft',
          tags: {
            connectOrCreate: [
              { where: { name: 'a' }, create: { name: 'a' } },
              { where: { name: 'b' }, create: { name: 'b' } },
            ],
          },
        }),
      }),
    );
  });

  it('update throws when article missing', async () => {
    prisma.article.findUnique.mockResolvedValue(null);
    await expect(
      service.update(articleId, { title: 'n' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('update throws when new author missing', async () => {
    prisma.article.findUnique.mockResolvedValue(row());
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.update(articleId, {
        authorId: '99999999-9999-4999-8999-999999999999',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('update clears and reconnects tags when dto.tags provided', async () => {
    prisma.article.findUnique.mockResolvedValue(row());
    const finalRow = row({ tags: [{ name: 'z' }] });
    prisma.article.update
      .mockResolvedValueOnce({}) // clear tags
      .mockResolvedValueOnce(finalRow);
    const out = await service.update(articleId, { tags: ['z'] });
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.article.update).toHaveBeenCalled();
    expect(out.tags).toEqual(['z']);
  });

  it('update without tags uses single update', async () => {
    prisma.article.findUnique.mockResolvedValue(row());
    const finalRow = row({ title: 'N' });
    prisma.article.update.mockResolvedValue(finalRow);
    const out = await service.update(articleId, { title: 'N' });
    expect(out.title).toBe('N');
    expect(prisma.article.update).toHaveBeenCalledTimes(1);
  });

  it('update disconnects author when authorId is null', async () => {
    prisma.article.findUnique.mockResolvedValue(row());
    const finalRow = row({ authorId: null });
    prisma.article.update.mockResolvedValue(finalRow);
    await service.update(articleId, { authorId: null });
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          author: { disconnect: true },
        }),
      }),
    );
  });

  it('update disconnects category when categoryId is null', async () => {
    prisma.article.findUnique.mockResolvedValue(row());
    const finalRow = row({ categoryId: null });
    prisma.article.update.mockResolvedValue(finalRow);
    await service.update(articleId, { categoryId: null });
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: { disconnect: true },
        }),
      }),
    );
  });

  it('update connects author when authorId is set and user exists', async () => {
    prisma.article.findUnique.mockResolvedValue(row());
    const aid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    prisma.user.findUnique.mockResolvedValue({ id: aid });
    prisma.article.update.mockResolvedValue(row({ authorId: aid }));
    await service.update(articleId, { authorId: aid });
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          author: { connect: { id: aid } },
        }),
      }),
    );
  });

  it('remove throws NotFound when delete fails', async () => {
    prisma.article.delete.mockRejectedValue(new Error('not found'));
    await expect(service.remove(articleId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('remove completes when delete succeeds', async () => {
    prisma.article.delete.mockResolvedValue({});
    await expect(service.remove(articleId)).resolves.toBeUndefined();
  });
});
