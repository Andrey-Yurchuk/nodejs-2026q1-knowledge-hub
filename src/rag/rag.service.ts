import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ArticleStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { GeminiService } from '../ai/gemini.service';
import { NotFoundError } from '../common/errors';
import { PrismaService } from '../database/prisma.service';
import type { RagVectorSearchFilter } from './build-qdrant-rag-filter';
import type { RagIndexDto } from './dto/rag-index.dto';
import type { RagChatDto } from './dto/rag-chat.dto';
import type { RagSearchDto } from './dto/rag-search.dto';
import type { LexicalArticleFilter } from './rag-lexical-articles.service';
import { RagLexicalArticlesService } from './rag-lexical-articles.service';
import { RagChunkingService } from './rag-chunking.service';
import { RagConversationService } from './rag-conversation.service';
import {
  reciprocalRankMerge,
  rerankByLexicalOverlap,
} from './rag-retrieval-hybrid';
import type { RagChunkVectorRecord } from './rag-vector-store.service';
import type { RagVectorHit } from './rag-vector-store.service';
import { RagVectorStoreService } from './rag-vector-store.service';

const RAG_CHAT_TOP_CHUNKS = 5;
const RRF_K = 60;
const LEXICAL_ARTICLE_CAP = 25;
const SEMANTIC_POOL_MAX = 40;
const LEXICAL_VECTOR_MAX = 24;

@Injectable()
export class RagService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly gemini: GeminiService,
    private readonly chunking: RagChunkingService,
    private readonly vectors: RagVectorStoreService,
    private readonly conversations: RagConversationService,
    private readonly lexicalArticles: RagLexicalArticlesService,
  ) {}

  async index(dto: RagIndexDto): Promise<{
    indexedArticles: number;
    indexedChunks: number;
    vectorCollection: string;
  }> {
    const onlyPublished = dto.onlyPublished !== false;
    const where: Prisma.ArticleWhereInput = {};
    if (dto.articleIds?.length) {
      where.id = { in: dto.articleIds };
    }
    if (onlyPublished) {
      where.status = ArticleStatus.published;
    }
    if (dto.updatedAfter) {
      where.updatedAt = { gte: new Date(dto.updatedAfter) };
    }

    const articles = await this.prisma.article.findMany({
      where,
      select: {
        id: true,
        title: true,
        content: true,
        status: true,
        categoryId: true,
        tags: { select: { id: true } },
      },
    });

    let indexedChunks = 0;
    for (const a of articles) {
      const body = `${a.title}\n\n${a.content}`;
      const chunks = this.chunking.chunkArticleBody(body);
      await this.vectors.deleteByArticleId(a.id);

      if (!chunks.length) {
        continue;
      }

      const embeddings = await this.gemini.embedTexts(chunks, {
        taskType: 'RETRIEVAL_DOCUMENT',
      });
      if (embeddings.length !== chunks.length) {
        throw new Error('Embedding count mismatch after indexing.');
      }

      const tagIds = a.tags.map((t) => t.id);
      const records: RagChunkVectorRecord[] = chunks.map((chunk, i) => ({
        articleId: a.id,
        articleTitle: a.title,
        articleStatus: a.status,
        categoryId: a.categoryId,
        tagIds,
        chunkIndex: i,
        chunk,
        vector: embeddings[i]!,
      }));

      await this.vectors.upsertArticleChunks(records);
      indexedChunks += chunks.length;
    }

    return {
      indexedArticles: articles.length,
      indexedChunks,
      vectorCollection: this.vectors.getCollectionName(),
    };
  }

  async search(dto: RagSearchDto): Promise<{
    results: Array<{
      articleId: string;
      articleTitle: string;
      chunk: string;
      similarity: number;
    }>;
  }> {
    const limit = dto.limit ?? 5;
    const [qVec] = await this.gemini.embedTexts([dto.query], {
      taskType: 'RETRIEVAL_QUERY',
    });
    const filter: RagVectorSearchFilter | undefined =
      dto.articleStatus || dto.categoryId || dto.tags?.length
        ? {
            articleStatus: dto.articleStatus,
            categoryId: dto.categoryId,
            tags: dto.tags,
          }
        : undefined;

    const hits = await this.hybridRetrieve(dto.query, qVec!, limit, filter);
    return {
      results: hits.map((h) => ({
        articleId: h.articleId,
        articleTitle: h.articleTitle,
        chunk: h.chunk,
        similarity: h.score,
      })),
    };
  }

  async chat(dto: RagChatDto): Promise<{
    answer: string;
    sources: Array<{
      articleId: string;
      articleTitle: string;
      relevantChunk: string;
    }>;
    conversationId: string;
  }> {
    const conversationId = dto.conversationId ?? randomUUID();
    const [qVec] = await this.gemini.embedTexts([dto.question], {
      taskType: 'RETRIEVAL_QUERY',
    });
    const hits = await this.hybridRetrieve(
      dto.question,
      qVec!,
      RAG_CHAT_TOP_CHUNKS,
      undefined,
    );

    const contextBlock = hits
      .map((h, i) => `[${i + 1}] (${h.articleTitle})\n${h.chunk}`)
      .join('\n\n---\n\n');

    const prior = this.conversations.getTurns(conversationId);
    const priorBlock = prior.length
      ? prior.map((t) => `${t.role}: ${t.text}`).join('\n')
      : '';

    const userPrompt = `${priorBlock ? `Prior conversation:\n${priorBlock}\n\n` : ''}Context excerpts from the knowledge base (use only these to answer):\n${contextBlock || '(no relevant excerpts found)'}\n\nCurrent question:\n${dto.question}`;

    const systemInstruction =
      'You are the Knowledge Hub assistant. Answer using ONLY the context excerpts when they are relevant. If excerpts are empty or insufficient, say you cannot answer from the knowledge base. Be concise and do not invent facts.';

    const { text: answer } = await this.gemini.generateWithContents(
      userPrompt,
      systemInstruction,
    );

    this.conversations.append(conversationId, 'user', dto.question);
    this.conversations.append(conversationId, 'assistant', answer);

    const sourcesMap = new Map<
      string,
      { articleId: string; articleTitle: string; relevantChunk: string }
    >();
    for (const h of hits) {
      if (!sourcesMap.has(h.articleId)) {
        sourcesMap.set(h.articleId, {
          articleId: h.articleId,
          articleTitle: h.articleTitle,
          relevantChunk: h.chunk,
        });
      }
    }

    return {
      answer,
      sources: [...sourcesMap.values()],
      conversationId,
    };
  }

  async removeArticleFromIndex(articleId: string): Promise<void> {
    const removed = await this.vectors.deleteByArticleId(articleId);
    if (!removed) {
      throw new NotFoundError();
    }
  }

  getChatHistory(conversationId: string) {
    return {
      conversationId,
      messages: this.conversations.getTurns(conversationId),
    };
  }

  private lexicalFilterFromVectorFilter(
    filter?: RagVectorSearchFilter,
  ): LexicalArticleFilter {
    const f: LexicalArticleFilter = {};
    if (filter?.articleStatus) {
      f.articleStatus = filter.articleStatus as ArticleStatus;
    }
    if (filter?.categoryId) {
      f.categoryId = filter.categoryId;
    }
    if (filter?.tags?.length) {
      f.tagIds = filter.tags;
    }
    return f;
  }

  private rerankLexicalWeight(): number {
    const raw = this.config.get<string>('RAG_RERANK_LEXICAL_WEIGHT');
    const n = raw !== undefined && raw !== null ? Number.parseFloat(String(raw)) : 0.35;
    if (!Number.isFinite(n) || n < 0) {
      return 0.35;
    }
    return Math.min(n, 2);
  }

  private async hybridRetrieve(
    query: string,
    qVec: number[],
    limit: number,
    filter?: RagVectorSearchFilter,
  ): Promise<RagVectorHit[]> {
    const semanticCap = Math.min(limit * 5, SEMANTIC_POOL_MAX);
    const semantic = await this.vectors.search(qVec, semanticCap, filter);

    const lexFilter = this.lexicalFilterFromVectorFilter(filter);
    const lexicalRows = await this.lexicalArticles.searchArticleIds(
      query,
      LEXICAL_ARTICLE_CAP,
      lexFilter,
    );
    const lexicalIds = lexicalRows.map((r) => r.articleId);

    const lexicalHits =
      lexicalIds.length > 0
        ? await this.vectors.search(
            qVec,
            Math.min(limit * 4, LEXICAL_VECTOR_MAX),
            filter,
            lexicalIds,
          )
        : [];

    const merged = reciprocalRankMerge([semantic, lexicalHits], RRF_K);
    return rerankByLexicalOverlap(
      query,
      merged,
      limit,
      this.rerankLexicalWeight(),
    );
  }
}
