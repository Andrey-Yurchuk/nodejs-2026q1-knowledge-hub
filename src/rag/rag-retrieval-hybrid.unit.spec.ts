import { describe, expect, it } from 'vitest';
import type { RagVectorHit } from './rag-vector-store.service';
import {
  chunkDedupeKey,
  lexicalOverlapRatio,
  reciprocalRankMerge,
  rerankByLexicalOverlap,
} from './rag-retrieval-hybrid';

function hit(
  articleId: string,
  chunkIndex: number,
  chunk: string,
  score: number,
  title = 'T',
): RagVectorHit {
  return { articleId, articleTitle: title, chunk, chunkIndex, score };
}

describe('rag-retrieval-hybrid', () => {
  it('chunkDedupeKey is stable', () => {
    expect(chunkDedupeKey(hit('a', 0, 'c', 1))).toBe('a:0');
  });

  it('reciprocalRankMerge prefers items strong in both lists', () => {
    const a = hit('1', 0, 'alpha beta', 0.5);
    const b = hit('2', 0, 'gamma', 0.9);
    const c = hit('1', 1, 'other', 0.4);
    const merged = reciprocalRankMerge(
      [
        [a, b],
        [a, c],
      ],
      60,
    );
    expect(merged.map((h) => chunkDedupeKey(h))).toContain('1:0');
    expect(merged[0].articleId).toBe('1');
    expect(merged[0].chunkIndex).toBe(0);
  });

  it('lexicalOverlapRatio reflects shared tokens', () => {
    expect(lexicalOverlapRatio('hello world', 'hello there')).toBeCloseTo(0.5);
    expect(lexicalOverlapRatio('', 'x')).toBe(0);
  });

  it('rerankByLexicalOverlap boosts chunks that share query tokens', () => {
    const hits: RagVectorHit[] = [
      hit('a', 0, 'unrelated text', 0.95),
      hit('b', 0, 'query token here', 0.7),
    ];
    const out = rerankByLexicalOverlap('query token', hits, 2, 1);
    expect(out[0].articleId).toBe('b');
    expect(out[0].score).toBeGreaterThan(out[1].score);
  });
});
