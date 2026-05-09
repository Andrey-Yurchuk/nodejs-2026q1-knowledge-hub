import { describe, expect, it } from 'vitest';
import { embeddingVectorSizeFromModel } from './embedding-vector-size';

describe('embeddingVectorSizeFromModel', () => {
  it('returns 768 for text-embedding-004', () => {
    expect(embeddingVectorSizeFromModel('text-embedding-004')).toBe(768);
    expect(embeddingVectorSizeFromModel('models/text-embedding-004')).toBe(
      768,
    );
  });
});
