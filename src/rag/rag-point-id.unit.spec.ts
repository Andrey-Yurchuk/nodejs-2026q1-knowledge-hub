import { afterEach, describe, expect, it, vi } from 'vitest';
import { ragChunkPointId } from './rag-point-id';

const TEST_NS_A = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const TEST_NS_B = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';

describe('ragChunkPointId', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('throws when RAG_CHUNK_POINT_NAMESPACE is unset', () => {
    expect(() => ragChunkPointId('550e8400-e29b-41d4-a716-446655440000', 0)).toThrow(
      /RAG_CHUNK_POINT_NAMESPACE/,
    );
  });

  it('is stable for the same article and chunk index when env is set', () => {
    vi.stubEnv('RAG_CHUNK_POINT_NAMESPACE', TEST_NS_A);
    const id = '550e8400-e29b-41d4-a716-446655440000';
    expect(ragChunkPointId(id, 0)).toBe(ragChunkPointId(id, 0));
    expect(ragChunkPointId(id, 0)).not.toBe(ragChunkPointId(id, 1));
  });

  it('uses RAG_CHUNK_POINT_NAMESPACE from env', () => {
    vi.stubEnv('RAG_CHUNK_POINT_NAMESPACE', TEST_NS_A);
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const withA = ragChunkPointId(id, 0);
    vi.stubEnv('RAG_CHUNK_POINT_NAMESPACE', TEST_NS_B);
    const withB = ragChunkPointId(id, 0);
    expect(withA).not.toBe(withB);
  });
});
