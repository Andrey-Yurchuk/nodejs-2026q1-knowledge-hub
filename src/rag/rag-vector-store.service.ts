import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QdrantClient } from '@qdrant/js-client-rest';
import type { Schemas } from '@qdrant/js-client-rest';
import { AppLoggerService } from '../common/logging/app-logger.service';
import { buildQdrantRagFilter, type RagVectorSearchFilter } from './build-qdrant-rag-filter';

function conditionsFromMust(
  must: Schemas['Filter']['must'],
): Schemas['Condition'][] {
  if (must == null) {
    return [];
  }
  return Array.isArray(must) ? must : [must];
}

function mergeArticleIdAllowlist(
  base: Schemas['Filter'] | undefined,
  allowlist: string[] | undefined,
): Schemas['Filter'] | undefined {
  if (!allowlist?.length) {
    return base;
  }

  const scoped: Schemas['Filter'] = {
    should: allowlist.map((id) => ({
      key: 'articleId',
      match: { value: id },
    })),
  };
  const must: Schemas['Condition'][] = [
    ...conditionsFromMust(base?.must),
    scoped,
  ];
  return { must };
}
import { embeddingVectorSizeFromModel } from './embedding-vector-size';
import { ragChunkPointId } from './rag-point-id';

export type RagChunkVectorRecord = {
  articleId: string;
  articleTitle: string;
  articleStatus: 'draft' | 'published' | 'archived';
  categoryId: string | null;
  tagIds: string[];
  chunkIndex: number;
  chunk: string;
  vector: number[];
};

export type RagVectorHit = {
  score: number;
  articleId: string;
  articleTitle: string;
  chunk: string;
  chunkIndex: number;
};

@Injectable()
export class RagVectorStoreService {
  private readonly client: QdrantClient;
  private readonly collection: string;
  private readonly vectorSize: number;
  private collectionReady = false;

  constructor(
    private readonly config: ConfigService,
    private readonly appLog: AppLoggerService,
  ) {
    const url =
      this.config.get<string>('RAG_VECTOR_DB_URL')?.trim() ??
      'http://localhost:6333';
    this.collection =
      this.config.get<string>('RAG_VECTOR_COLLECTION')?.trim() ??
      'knowledge_hub_articles';
    const embedModel =
      this.config.get<string>('GEMINI_EMBEDDING_MODEL')?.trim() ??
      'gemini-embedding-001';
    this.vectorSize = embeddingVectorSizeFromModel(embedModel);
    this.client = new QdrantClient({
      url,
      timeout: 120,
      checkCompatibility: false,
    });
  }

  async upsertArticleChunks(records: RagChunkVectorRecord[]): Promise<void> {
    if (!records.length) {
      return;
    }
    await this.ensureCollection();
    const points = records.map((r) => ({
      id: ragChunkPointId(r.articleId, r.chunkIndex),
      vector: r.vector,
      payload: {
        articleId: r.articleId,
        articleTitle: r.articleTitle,
        articleStatus: r.articleStatus,
        categoryId: r.categoryId ?? '',
        tagIds: [...r.tagIds].sort(),
        chunkIndex: r.chunkIndex,
        chunk: r.chunk,
      },
    }));
    await this.wrap503('Qdrant upsert failed.', () =>
      this.client.upsert(this.collection, {
        wait: true,
        points,
      }),
    );
  }

  async deleteByArticleId(articleId: string): Promise<boolean> {
    await this.ensureCollection();
    const filter = {
      must: [{ key: 'articleId', match: { value: articleId } }],
    };
    const countRes = await this.wrap503('Qdrant count failed.', () =>
      this.client.count(this.collection, {
        filter,
        exact: true,
      }),
    );
    const n = countRes.count ?? 0;
    if (n === 0) {
      return false;
    }
    await this.wrap503('Qdrant delete failed.', () =>
      this.client.delete(this.collection, {
        wait: true,
        filter,
      }),
    );
    return true;
  }

  async search(
    queryVector: number[],
    limit: number,
    filter?: RagVectorSearchFilter,
    articleIdAllowlist?: string[],
  ): Promise<RagVectorHit[]> {
    await this.ensureCollection();
    const qf = mergeArticleIdAllowlist(
      buildQdrantRagFilter(filter),
      articleIdAllowlist,
    );
    const results = await this.wrap503('Qdrant search failed.', () =>
      this.client.search(this.collection, {
        vector: queryVector,
        limit,
        filter: qf,
        with_payload: true,
      }),
    );
    const out: RagVectorHit[] = [];
    for (const hit of results) {
      const p = hit.payload as Record<string, unknown> | null | undefined;
      if (!p) {
        continue;
      }
      const articleId = String(p.articleId ?? '');
      const articleTitle = String(p.articleTitle ?? '');
      const chunk = String(p.chunk ?? '');
      const chunkIndex = Number(p.chunkIndex ?? 0);
      if (!articleId || !chunk) {
        continue;
      }
      out.push({
        score: hit.score ?? 0,
        articleId,
        articleTitle,
        chunk,
        chunkIndex,
      });
    }
    return out;
  }

  getCollectionName(): string {
    return this.collection;
  }

  private async ensureCollection(): Promise<void> {
    if (this.collectionReady) {
      return;
    }
    await this.wrap503('Qdrant is unavailable.', async () => {
      const cols = await this.client.getCollections();
      const exists = cols.collections.some((c) => c.name === this.collection);
      if (!exists) {
        try {
          await this.client.createCollection(this.collection, {
            vectors: { size: this.vectorSize, distance: 'Cosine' },
          });
        } catch (createErr) {
          const colsAfter = await this.client.getCollections();
          if (
            !colsAfter.collections.some((c) => c.name === this.collection)
          ) {
            throw createErr;
          }
        }
      }
    });
    this.collectionReady = true;
  }

  private async wrap503<T>(
    message: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof HttpException) {
        throw e;
      }
      const detail = e instanceof Error ? e.message : String(e);
      this.appLog.warn(`RAG vector store: ${detail}`, 'RagVectorStore');
      throw new HttpException(
        {
          statusCode: HttpStatus.SERVICE_UNAVAILABLE,
          message,
          error: 'Service Unavailable',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
