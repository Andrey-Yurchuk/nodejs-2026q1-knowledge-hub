import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { NotFoundError } from '../common/errors';
import { PrismaService } from '../database/prisma.service';
import { StoredComment } from '../database/stored-entities';
import { CreateCommentDto } from './dto/create-comment.dto';

@Injectable()
export class CommentService {
  constructor(private readonly prisma: PrismaService) {}

  private toStored(row: {
    id: string;
    content: string;
    articleId: string;
    authorId: string | null;
    createdAt: Date;
  }): StoredComment {
    return {
      id: row.id,
      content: row.content,
      articleId: row.articleId,
      authorId: row.authorId,
      createdAt: row.createdAt.getTime(),
    };
  }

  async findByArticleId(articleId: string): Promise<StoredComment[]> {
    const rows = await this.prisma.comment.findMany({
      where: { articleId },
      orderBy: { id: 'asc' },
    });
    return rows.map((c) => this.toStored(c));
  }

  async findOne(id: string): Promise<StoredComment> {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) {
      throw new NotFoundError();
    }
    return this.toStored(comment);
  }

  async create(dto: CreateCommentDto): Promise<StoredComment> {
    const article = await this.prisma.article.findUnique({
      where: { id: dto.articleId },
    });
    if (!article) {
      throw new UnprocessableEntityException();
    }
    if (dto.authorId != null) {
      const author = await this.prisma.user.findUnique({
        where: { id: dto.authorId },
      });
      if (!author) {
        throw new NotFoundError();
      }
    }

    const comment = await this.prisma.comment.create({
      data: {
        content: dto.content,
        articleId: dto.articleId,
        authorId: dto.authorId ?? null,
      },
    });
    return this.toStored(comment);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.comment.delete({ where: { id } });
    } catch {
      throw new NotFoundError();
    }
  }
}
