import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AiArticleLoader } from './ai-article.loader';
import { AiCacheService } from './ai-cache.service';
import { AiController } from './ai.controller';
import { AiConversationService } from './ai-conversation.service';
import { AiRateLimitMiddleware } from './ai-rate-limit.middleware';
import { AiUsageService } from './ai-usage.service';
import { GeminiService } from './gemini.service';

@Module({
  controllers: [AiController],
  providers: [
    GeminiService,
    AiCacheService,
    AiUsageService,
    AiConversationService,
    AiArticleLoader,
    AiRateLimitMiddleware,
  ],
  exports: [GeminiService],
})
export class AiModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(AiRateLimitMiddleware).forRoutes(AiController);
  }
}
