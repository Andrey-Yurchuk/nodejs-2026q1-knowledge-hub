import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RagChunkingService } from './rag-chunking.service';
import { RagConversationService } from './rag-conversation.service';
import { RagController } from './rag.controller';
import { RagLexicalArticlesService } from './rag-lexical-articles.service';
import { RagService } from './rag.service';
import { RagVectorStoreService } from './rag-vector-store.service';

@Module({
  imports: [AiModule],
  controllers: [RagController],
  providers: [
    RagChunkingService,
    RagVectorStoreService,
    RagLexicalArticlesService,
    RagConversationService,
    RagService,
  ],
  exports: [RagChunkingService, RagVectorStoreService],
})
export class RagModule {}
