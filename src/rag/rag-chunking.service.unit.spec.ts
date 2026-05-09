import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { RagChunkingService } from './rag-chunking.service';

describe('RagChunkingService', () => {
  it('uses RAG_CHUNK_SIZE and RAG_CHUNK_OVERLAP from config', () => {
    const config = {
      get: (key: string) =>
        key === 'RAG_CHUNK_SIZE'
          ? '4'
          : key === 'RAG_CHUNK_OVERLAP'
            ? '1'
            : undefined,
    } as unknown as ConfigService;

    const svc = new RagChunkingService(config);
    expect(svc.chunkArticleBody('abcdefghij')).toEqual([
      'abcd',
      'defg',
      'ghij',
    ]);
  });
});
