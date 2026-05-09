import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ArticleStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiService } from '../ai/gemini.service';
import { NotFoundError } from '../common/errors';
import { PrismaService } from '../database/prisma.service';
import { RagChunkingService } from './rag-chunking.service';
import { RagConversationService } from './rag-conversation.service';
import { RagLexicalArticlesService } from './rag-lexical-articles.service';
import { RagService } from './rag.service';
import { RagVectorStoreService } from './rag-vector-store.service';

const articleId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const tagId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const categoryId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function publishedArticle() {
  return {
    id: articleId,
    title: 'Title',
    content: 'Body',
    status: ArticleStatus.published,
    categoryId: null as string | null,
    tags: [{ id: tagId }],
  };
}

describe('RagService', () => {
  let service: RagService;
  let prisma: { article: { findMany: ReturnType<typeof vi.fn> } };
  let gemini: {
    embedTexts: ReturnType<typeof vi.fn>;
    generateWithContents: ReturnType<typeof vi.fn>;
  };
  let chunking: { chunkArticleBody: ReturnType<typeof vi.fn> };
  let vectors: {
    deleteByArticleId: ReturnType<typeof vi.fn>;
    upsertArticleChunks: ReturnType<typeof vi.fn>;
    search: ReturnType<typeof vi.fn>;
    getCollectionName: ReturnType<typeof vi.fn>;
  };
  let lexical: { searchArticleIds: ReturnType<typeof vi.fn> };

  const configStub = {
    get: (key: string) => {
      if (key === 'RAG_CONVERSATION_MAX_MESSAGES') return '50';
      if (key === 'RAG_RERANK_LEXICAL_WEIGHT') return '0.35';
      return undefined;
    },
  };

  beforeEach(async () => {
    prisma = { article: { findMany: vi.fn() } };
    gemini = {
      embedTexts: vi.fn(),
      generateWithContents: vi.fn(),
    };
    chunking = { chunkArticleBody: vi.fn() };
    vectors = {
      deleteByArticleId: vi.fn(),
      upsertArticleChunks: vi.fn(),
      search: vi.fn(),
      getCollectionName: vi.fn().mockReturnValue('knowledge_hub_articles'),
    };
    lexical = { searchArticleIds: vi.fn().mockResolvedValue([]) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        RagService,
        RagConversationService,
        { provide: ConfigService, useValue: configStub },
        { provide: PrismaService, useValue: prisma },
        { provide: GeminiService, useValue: gemini },
        { provide: RagChunkingService, useValue: chunking },
        { provide: RagVectorStoreService, useValue: vectors },
        { provide: RagLexicalArticlesService, useValue: lexical },
      ],
    }).compile();

    service = moduleRef.get(RagService);
  });

  it('index deletes old vectors, embeds chunks, and upserts', async () => {
    prisma.article.findMany.mockResolvedValue([publishedArticle()]);
    chunking.chunkArticleBody.mockReturnValue(['chunk-one']);
    gemini.embedTexts.mockResolvedValue([[0.1, 0.2, 0.3]]);

    const res = await service.index({});

    expect(vectors.deleteByArticleId).toHaveBeenCalledWith(articleId);
    expect(gemini.embedTexts).toHaveBeenCalledWith(['chunk-one'], {
      taskType: 'RETRIEVAL_DOCUMENT',
    });
    expect(vectors.upsertArticleChunks).toHaveBeenCalledWith([
      expect.objectContaining({
        articleId,
        articleTitle: 'Title',
        chunk: 'chunk-one',
        chunkIndex: 0,
        vector: [0.1, 0.2, 0.3],
        tagIds: [tagId],
      }),
    ]);
    expect(res).toEqual({
      indexedArticles: 1,
      indexedChunks: 1,
      vectorCollection: 'knowledge_hub_articles',
    });
  });

  it('index skips embed and upsert when chunking yields no chunks', async () => {
    prisma.article.findMany.mockResolvedValue([publishedArticle()]);
    chunking.chunkArticleBody.mockReturnValue([]);

    await service.index({});

    expect(vectors.deleteByArticleId).toHaveBeenCalledWith(articleId);
    expect(gemini.embedTexts).not.toHaveBeenCalled();
    expect(vectors.upsertArticleChunks).not.toHaveBeenCalled();
  });

  it('index applies updatedAfter on article query', async () => {
    prisma.article.findMany.mockResolvedValue([]);
    await service.index({ updatedAfter: '2026-01-01T00:00:00.000Z' });
    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          updatedAt: { gte: new Date('2026-01-01T00:00:00.000Z') },
        }),
      }),
    );
  });

  it('index with onlyPublished false does not filter by status', async () => {
    prisma.article.findMany.mockResolvedValue([]);
    await service.index({ onlyPublished: false });
    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
      }),
    );
  });

  it('search embeds query and passes optional vector filter', async () => {
    const qVec = [1, 2, 3];
    gemini.embedTexts.mockResolvedValue([qVec]);
    vectors.search.mockResolvedValue([
      {
        score: 0.88,
        articleId,
        articleTitle: 'Title',
        chunk: 'hit',
        chunkIndex: 0,
      },
    ]);

    const out = await service.search({
      query: 'hello',
      limit: 10,
      articleStatus: 'published',
      categoryId,
      tags: [tagId],
    });

    expect(gemini.embedTexts).toHaveBeenCalledWith(['hello'], {
      taskType: 'RETRIEVAL_QUERY',
    });
    expect(vectors.search).toHaveBeenCalledWith(qVec, 40, {
      articleStatus: 'published',
      categoryId,
      tags: [tagId],
    });
    expect(out.results[0]).toMatchObject({
      articleId,
      articleTitle: 'Title',
      chunk: 'hit',
      similarity: 0.88,
    });
  });

  it('search runs lexical FTS then a second vector search scoped to matched article ids', async () => {
    const qVec = [1, 0, 0];
    gemini.embedTexts.mockResolvedValue([qVec]);
    lexical.searchArticleIds.mockResolvedValue([{ articleId, rank: 0.1 }]);
    vectors.search
      .mockResolvedValueOnce([
        {
          score: 0.5,
          articleId,
          articleTitle: 'Title',
          chunk: 'alpha',
          chunkIndex: 0,
        },
      ])
      .mockResolvedValueOnce([
        {
          score: 0.55,
          articleId,
          articleTitle: 'Title',
          chunk: 'beta',
          chunkIndex: 1,
        },
      ]);

    await service.search({ query: 'beta', limit: 5 });

    expect(lexical.searchArticleIds).toHaveBeenCalledWith('beta', 25, {});
    expect(vectors.search).toHaveBeenCalledTimes(2);
    expect(vectors.search).toHaveBeenNthCalledWith(1, qVec, 25, undefined);
    expect(vectors.search).toHaveBeenNthCalledWith(2, qVec, 20, undefined, [articleId]);
  });

  it('chat searches top chunks, generates answer, and stores turns', async () => {
    const qVec = [0.5, 0.5];
    gemini.embedTexts.mockResolvedValue([qVec]);
    vectors.search.mockResolvedValue([
      {
        score: 0.9,
        articleId,
        articleTitle: 'KB',
        chunk: 'excerpt',
        chunkIndex: 0,
      },
    ]);
    gemini.generateWithContents.mockResolvedValue({ text: 'Grounded reply' });

    const out = await service.chat({ question: 'What is X?' });

    expect(vectors.search).toHaveBeenCalledWith(qVec, 25, undefined);
    expect(gemini.generateWithContents).toHaveBeenCalled();
    expect(out.answer).toBe('Grounded reply');
    expect(out.sources).toEqual([
      {
        articleId,
        articleTitle: 'KB',
        relevantChunk: 'excerpt',
      },
    ]);

    const hist = service.getChatHistory(out.conversationId);
    expect(hist.messages).toEqual([
      { role: 'user', text: 'What is X?' },
      { role: 'assistant', text: 'Grounded reply' },
    ]);
  });

  it('removeArticleFromIndex throws NotFoundError when nothing was deleted', async () => {
    vectors.deleteByArticleId.mockResolvedValue(false);
    await expect(service.removeArticleFromIndex(articleId)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('removeArticleFromIndex succeeds when delete returns true', async () => {
    vectors.deleteByArticleId.mockResolvedValue(true);
    await service.removeArticleFromIndex(articleId);
    expect(vectors.deleteByArticleId).toHaveBeenCalledWith(articleId);
  });
});
