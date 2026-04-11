import { Injectable, NotFoundException } from '@nestjs/common';
import { Article, Prisma } from '@prisma/client';
import { ArticleStatus } from '../common/enums/article-status.enum';
import { PrismaService } from '../database/prisma.service';
import { StoredArticle } from '../database/stored-entities';
import { ArticleQueryDto } from './dto/article-query.dto';
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';

@Injectable()
export class ArticleService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly includeTags = { tags: true } as const;

  private toStored(
    a: Article & { tags: { name: string }[] },
  ): StoredArticle {
    return {
      id: a.id,
      title: a.title,
      content: a.content,
      status: a.status as ArticleStatus,
      authorId: a.authorId,
      categoryId: a.categoryId,
      tags: a.tags.map((t) => t.name),
      createdAt: a.createdAt.getTime(),
      updatedAt: a.updatedAt.getTime(),
    };
  }

  private buildWhere(query: ArticleQueryDto): Prisma.ArticleWhereInput {
    const where: Prisma.ArticleWhereInput = {};
    if (query.status !== undefined) {
      where.status = query.status as Article['status'];
    }
    if (query.categoryId !== undefined) {
      where.categoryId = query.categoryId;
    }
    if (query.tag !== undefined) {
      where.tags = { some: { name: query.tag } };
    }
    return where;
  }

  async findAll(query: ArticleQueryDto): Promise<StoredArticle[]> {
    const rows = await this.prisma.article.findMany({
      where: this.buildWhere(query),
      include: this.includeTags,
      orderBy: { id: 'asc' },
    });
    return rows.map((r) => this.toStored(r));
  }

  async findOne(id: string): Promise<StoredArticle> {
    const article = await this.prisma.article.findUnique({
      where: { id },
      include: this.includeTags,
    });
    if (!article) {
      throw new NotFoundException();
    }
    return this.toStored(article);
  }

  async create(dto: CreateArticleDto): Promise<StoredArticle> {
    if (dto.authorId != null) {
      const u = await this.prisma.user.findUnique({
        where: { id: dto.authorId },
      });
      if (!u) {
        throw new NotFoundException();
      }
    }
    if (dto.categoryId != null) {
      const c = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!c) {
        throw new NotFoundException();
      }
    }

    const article = await this.prisma.article.create({
      data: {
        title: dto.title,
        content: dto.content,
        status: (dto.status ?? ArticleStatus.DRAFT) as Article['status'],
        authorId: dto.authorId ?? null,
        categoryId: dto.categoryId ?? null,
        tags: {
          connectOrCreate: (dto.tags ?? []).map((name) => ({
            where: { name },
            create: { name },
          })),
        },
      },
      include: this.includeTags,
    });
    return this.toStored(article);
  }

  async update(id: string, dto: UpdateArticleDto): Promise<StoredArticle> {
    const existing = await this.prisma.article.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException();
    }

    if (dto.authorId !== undefined && dto.authorId != null) {
      const u = await this.prisma.user.findUnique({
        where: { id: dto.authorId },
      });
      if (!u) {
        throw new NotFoundException();
      }
    }
    if (dto.categoryId !== undefined && dto.categoryId != null) {
      const c = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!c) {
        throw new NotFoundException();
      }
    }

    const data: Prisma.ArticleUpdateInput = {};
    if (dto.title !== undefined) {
      data.title = dto.title;
    }
    if (dto.content !== undefined) {
      data.content = dto.content;
    }
    if (dto.status !== undefined) {
      data.status = dto.status as Article['status'];
    }
    if (dto.authorId !== undefined) {
      data.author =
        dto.authorId === null
          ? { disconnect: true }
          : { connect: { id: dto.authorId } };
    }
    if (dto.categoryId !== undefined) {
      data.category =
        dto.categoryId === null
          ? { disconnect: true }
          : { connect: { id: dto.categoryId } };
    }

    const article = await this.prisma.$transaction(async (tx) => {
      if (dto.tags !== undefined) {
        await tx.article.update({
          where: { id },
          data: { tags: { set: [] } },
        });
        return tx.article.update({
          where: { id },
          data: {
            ...data,
            tags: {
              connectOrCreate: dto.tags.map((name) => ({
                where: { name },
                create: { name },
              })),
            },
          },
          include: this.includeTags,
        });
      }
      return tx.article.update({
        where: { id },
        data,
        include: this.includeTags,
      });
    });

    return this.toStored(article);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.article.delete({ where: { id } });
    } catch {
      throw new NotFoundException();
    }
  }
}
