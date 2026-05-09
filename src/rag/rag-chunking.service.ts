import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { chunkArticleText } from './chunk-text';

@Injectable()
export class RagChunkingService {
  constructor(private readonly config: ConfigService) {}

  chunkArticleBody(text: string): string[] {
    const chunkSize = Number(
      this.config.get<string>('RAG_CHUNK_SIZE') ?? '800',
    );
    const overlap = Number(
      this.config.get<string>('RAG_CHUNK_OVERLAP') ?? '200',
    );
    return chunkArticleText(text, chunkSize, overlap);
  }
}
