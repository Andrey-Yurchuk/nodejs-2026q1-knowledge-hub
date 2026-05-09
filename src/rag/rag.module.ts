import { Module } from '@nestjs/common';
import { RagChunkingService } from './rag-chunking.service';

@Module({
  providers: [RagChunkingService],
  exports: [RagChunkingService],
})
export class RagModule {}
