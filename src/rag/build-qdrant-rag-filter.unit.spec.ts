import { describe, expect, it } from 'vitest';
import { buildQdrantRagFilter } from './build-qdrant-rag-filter';

describe('buildQdrantRagFilter', () => {
  it('returns undefined for empty filter', () => {
    expect(buildQdrantRagFilter(undefined)).toBeUndefined();
    expect(buildQdrantRagFilter({})).toBeUndefined();
  });

  it('combines status, category, and tags with must', () => {
    const f = buildQdrantRagFilter({
      articleStatus: 'published',
      categoryId: 'cat-1',
      tags: ['t1', 't2'],
    });
    expect(f?.must).toHaveLength(4);
    expect(f?.must?.[0]).toEqual({
      key: 'articleStatus',
      match: { value: 'published' },
    });
    expect(f?.must?.[1]).toEqual({
      key: 'categoryId',
      match: { value: 'cat-1' },
    });
    expect(f?.must?.[2]).toEqual({ key: 'tagIds', match: { value: 't1' } });
    expect(f?.must?.[3]).toEqual({ key: 'tagIds', match: { value: 't2' } });
  });
});
