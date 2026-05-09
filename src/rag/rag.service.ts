import { Injectable } from '@nestjs/common';
import { ArticleStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { GeminiService } from '../ai/gemini.service';
import { NotFoundError } from '../common/errors';
import { PrismaService } from '../database/prisma.service';
import type { RagVectorSearchFilter } from './build-qdrant-rag-filter';
import type { RagIndexDto } from './dto/rag-index.dto';
import type { RagChatDto } from './dto/rag-chat.dto';
import type { RagSearchDto } from './dto/rag-search.dto';
import { RagChunkingService } from './rag-chunking.service';
import { RagConversationService } from './rag-conversation.service';
import type { RagChunkVectorRecord } from './rag-vector-store.service';
import { RagVectorStoreService } from './rag-vector-store.service';

const RAG_CHAT_TOP_CHUNKS = 5;

@Injectable()
export class RagService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiService,
    private readonly chunking: RagChunkingService,
    private readonly vectors: RagVectorStoreService,
    private readonly conversations: RagConversationService,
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

    const hits = await this.vectors.search(qVec!, limit, filter);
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
    const hits = await this.vectors.search(qVec!, RAG_CHAT_TOP_CHUNKS);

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
}
