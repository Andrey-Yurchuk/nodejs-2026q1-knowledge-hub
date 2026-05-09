import { Injectable } from '@nestjs/common';
import { ArticleStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

export type LexicalArticleFilter = {
  articleStatus?: ArticleStatus;
  categoryId?: string;
  tagIds?: string[];
};

@Injectable()
export class RagLexicalArticlesService {
  constructor(private readonly prisma: PrismaService) {}

  async searchArticleIds(
    query: string,
    take: number,
    filter: LexicalArticleFilter,
  ): Promise<{ articleId: string; rank: number }[]> {
    const q = query.trim();
    if (!q.length || take < 1) {
      return [];
    }

    const whereParts: Prisma.Sql[] = [
      Prisma.sql`to_tsvector('simple', coalesce(a.title, '') || ' ' || coalesce(a.content, ''))
        @@ plainto_tsquery('simple', ${q})`,
    ];

    if (filter.articleStatus) {
      whereParts.push(
        Prisma.sql`a.status = ${filter.articleStatus}::"ArticleStatus"`,
      );
    }
    if (filter.categoryId) {
      whereParts.push(Prisma.sql`a."categoryId" = ${filter.categoryId}::uuid`);
    }
    if (filter.tagIds?.length) {
      const tagSql = Prisma.join(
        filter.tagIds.map((id) => Prisma.sql`${id}::uuid`),
      );
      whereParts.push(Prisma.sql`(
        SELECT COUNT(DISTINCT att."B")::int
        FROM "_ArticleToTag" att
        WHERE att."A" = a.id AND att."B" IN (${tagSql})
      ) = ${filter.tagIds.length}`);
    }

    const whereSql = Prisma.join(whereParts, ' AND ');

    const rows = await this.prisma.$queryRaw<{ id: string; rank: number }[]>(
      Prisma.sql`
        SELECT a.id,
          ts_rank_cd(
            to_tsvector('simple', coalesce(a.title, '') || ' ' || coalesce(a.content, '')),
            plainto_tsquery('simple', ${q})
          ) AS rank
        FROM articles a
        WHERE ${whereSql}
        ORDER BY rank DESC NULLS LAST
        LIMIT ${take}::int
      `,
    );

    return rows.map((r) => ({ articleId: r.id, rank: Number(r.rank) || 0 }));
  }
}
