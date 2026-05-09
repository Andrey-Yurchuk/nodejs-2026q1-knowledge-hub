import { describe, expect, it } from 'vitest';
import { embeddingVectorSizeFromModel } from './embedding-vector-size';

describe('embeddingVectorSizeFromModel', () => {
  it('returns configured output dimension for embedding models', () => {
    expect(embeddingVectorSizeFromModel('gemini-embedding-001')).toBe(768);
    expect(embeddingVectorSizeFromModel('models/gemini-embedding-001')).toBe(
      768,
    );
    expect(embeddingVectorSizeFromModel('text-embedding-004')).toBe(768);
  });
});
