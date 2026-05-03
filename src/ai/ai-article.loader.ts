import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../common/errors';
import { PrismaService } from '../database/prisma.service';

export type AiArticleSlice = {
  id: string;
  title: string;
  content: string;
  updatedAtMs: number;
};

@Injectable()
export class AiArticleLoader {
  constructor(private readonly prisma: PrismaService) {}

  async loadOrThrow(id: string): Promise<AiArticleSlice> {
    const row = await this.prisma.article.findUnique({
      where: { id },
      select: { id: true, title: true, content: true, updatedAt: true },
    });
    if (!row) {
      throw new NotFoundError();
    }
    return {
      id: row.id,
      title: row.title,
      content: row.content,
      updatedAtMs: row.updatedAt.getTime(),
    };
  }
}
