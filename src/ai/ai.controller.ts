import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AiArticleLoader } from './ai-article.loader';
import { AiCacheService } from './ai-cache.service';
import { AiConversationService } from './ai-conversation.service';
import { AiUsageService } from './ai-usage.service';
import {
  coerceSummarizePlainText,
  parseAnalyzeJsonEnvelope,
  parseTranslateJsonEnvelope,
} from './ai-response.parse';
import { AnalyzeArticleDto, AnalyzeTask } from './dto/analyze-article.dto';
import { GeneratePromptDto } from './dto/generate-prompt.dto';
import {
  SummarizeArticleDto,
  SummarizeMaxLength,
} from './dto/summarize-article.dto';
import { TranslateArticleDto } from './dto/translate-article.dto';
import { GeminiService } from './gemini.service';
import { buildAnalyzeUserPrompt } from './prompts/analyze.prompt';
import { buildGenerateUserPrompt } from './prompts/generate.prompt';
import { buildSummarizeUserPrompt } from './prompts/summarize.prompt';
import { buildTranslateUserPrompt } from './prompts/translate.prompt';

const MAX_TRANSLATED_FALLBACK = 500_000;

@Controller('ai')
@ApiTags('ai')
@ApiBearerAuth('JWT')
export class AiController {
  constructor(
    private readonly articles: AiArticleLoader,
    private readonly gemini: GeminiService,
    private readonly cache: AiCacheService,
    private readonly usage: AiUsageService,
    private readonly conversations: AiConversationService,
  ) {}

  @Get('usage')
  @ApiOkResponse({
    schema: {
      example: {
        totalRequests: 12,
        diagnostics: {
          processUptimeSec: 3600,
        },
      },
    },
  })
  getUsageSnapshot() {
    return this.usage.snapshot();
  }

  @Post('articles/:articleId/summarize')
  @HttpCode(HttpStatus.OK)
  async summarizeArticle(
    @Param('articleId', ParseUUIDPipe) articleId: string,
    @Body() dto: SummarizeArticleDto,
  ) {
    this.usage.recordRequest('summarize');
    const article = await this.articles.loadOrThrow(articleId);

    const maxLength = dto.maxLength ?? SummarizeMaxLength.medium;

    const cacheKey = AiCacheService.summarizeKey({
      articleId: article.id,
      updatedAtMs: article.updatedAtMs,
      maxLength,
    });

    type CachedSummarize = {
      summary: string;
      originalLength: number;
      summaryLength: number;
    };

    const hit = this.cache.get<CachedSummarize>(cacheKey);
    if (hit) {
      this.usage.recordCache('summarize', 'hit');
      return { articleId: article.id, ...hit };
    }
    this.usage.recordCache('summarize', 'miss');

    const userPrompt = buildSummarizeUserPrompt({
      title: article.title,
      content: article.content,
      maxLength,
    });

    const t0 = Date.now();
    const { text, usageMetadata } =
      await this.gemini.generateWithContents(userPrompt);
    this.usage.recordGeminiLatency('summarize', Date.now() - t0);

    if (usageMetadata) {
      this.usage.recordTokens(usageMetadata);
    }

    const summary = coerceSummarizePlainText(text);
    const payload: CachedSummarize = {
      summary,
      originalLength: article.content.length,
      summaryLength: summary.length,
    };
    this.cache.set(cacheKey, payload);

    return { articleId: article.id, ...payload };
  }

  @Post('articles/:articleId/translate')
  @HttpCode(HttpStatus.OK)
  async translateArticle(
    @Param('articleId', ParseUUIDPipe) articleId: string,
    @Body() dto: TranslateArticleDto,
  ) {
    this.usage.recordRequest('translate');
    const article = await this.articles.loadOrThrow(articleId);

    const normSource = dto.sourceLanguage?.trim() ?? '';
    const normTarget = dto.targetLanguage.trim();

    const cacheKey = AiCacheService.translateKey({
      articleId: article.id,
      updatedAtMs: article.updatedAtMs,
      targetLanguage: normTarget,
      sourceLanguage: normSource,
    });

    type CachedTranslate = {
      translatedText: string;
      detectedLanguage: string;
    };

    const hit = this.cache.get<CachedTranslate>(cacheKey);
    if (hit) {
      this.usage.recordCache('translate', 'hit');
      return { articleId: article.id, ...hit };
    }
    this.usage.recordCache('translate', 'miss');

    const userPrompt = buildTranslateUserPrompt({
      title: article.title,
      content: article.content,
      targetLanguage: normTarget,
      sourceLanguage: dto.sourceLanguage?.trim() || undefined,
    });

    const t1 = Date.now();
    const { text, usageMetadata } =
      await this.gemini.generateWithContents(userPrompt);
    this.usage.recordGeminiLatency('translate', Date.now() - t1);

    if (usageMetadata) {
      this.usage.recordTokens(usageMetadata);
    }

    const parsed = parseTranslateJsonEnvelope(text);
    let translatedText = text.trim().slice(0, MAX_TRANSLATED_FALLBACK);
    let detectedLanguage = 'unknown';
    if (parsed) {
      translatedText = parsed.translatedText;
      detectedLanguage = parsed.detectedLanguage;
    }

    const payload: CachedTranslate = { translatedText, detectedLanguage };
    this.cache.set(cacheKey, payload);

    return { articleId: article.id, ...payload };
  }

  @Post('articles/:articleId/analyze')
  @HttpCode(HttpStatus.OK)
  async analyzeArticle(
    @Param('articleId', ParseUUIDPipe) articleId: string,
    @Body() dto: AnalyzeArticleDto,
  ) {
    this.usage.recordRequest('analyze');
    const article = await this.articles.loadOrThrow(articleId);
    const task = dto.task ?? AnalyzeTask.review;

    const userPrompt = buildAnalyzeUserPrompt({
      title: article.title,
      content: article.content,
      task,
    });

    const t2 = Date.now();
    const { text, usageMetadata } =
      await this.gemini.generateWithContents(userPrompt);
    this.usage.recordGeminiLatency('analyze', Date.now() - t2);

    if (usageMetadata) {
      this.usage.recordTokens(usageMetadata);
    }

    const structured = parseAnalyzeJsonEnvelope(text);
    const fallbackAnalysis = coerceSummarizePlainText(text).slice(0, 120_000);
    const body = structured ?? {
      analysis:
        fallbackAnalysis.length > 0 ? fallbackAnalysis : '(no analysis)',
      suggestions: [] as string[],
      severity: 'info' as const,
    };

    return {
      articleId: article.id,
      analysis: body.analysis,
      suggestions: body.suggestions,
      severity: body.severity,
    };
  }

  @Post('generate')
  @HttpCode(HttpStatus.OK)
  async generatePrompt(@Body() dto: GeneratePromptDto) {
    this.usage.recordRequest('generate');

    const { id: sessionId, bucket } = this.conversations.resolveSession(
      dto.sessionId,
    );

    this.conversations.appendUser(bucket, buildGenerateUserPrompt(dto.prompt));

    const contents = this.conversations.toGeminiContents(bucket);

    const t3 = Date.now();
    const { text, usageMetadata } =
      await this.gemini.generateWithConversation(contents);
    this.usage.recordGeminiLatency('generate', Date.now() - t3);

    if (usageMetadata) {
      this.usage.recordTokens(usageMetadata);
    }

    this.conversations.appendModel(bucket, text);

    return { reply: text, sessionId };
  }
}
