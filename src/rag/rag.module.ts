import { Module } from '@nestjs/common';
import { RagChunkingService } from './rag-chunking.service';
import { RagVectorStoreService } from './rag-vector-store.service';

@Module({
  providers: [RagChunkingService, RagVectorStoreService],
  exports: [RagChunkingService, RagVectorStoreService],
})
export class RagModule {}
