import { describe, expect, it } from 'vitest';
import { AiCacheService } from './ai-cache.service';

describe('AiCacheService static keys', () => {
  it('builds deterministic summarize key', () => {
    expect(
      AiCacheService.summarizeKey({
        articleId: 'a',
        updatedAtMs: 1,
        maxLength: 'medium',
      }),
    ).toBe('sum:a:1:medium');
  });

  it('isolates translate params in key', () => {
    expect(
      AiCacheService.translateKey({
        articleId: 'x',
        updatedAtMs: 2,
        targetLanguage: 'de',
        sourceLanguage: 'en',
      }),
    ).toBe('tr:x:2:de:en');
  });
});
