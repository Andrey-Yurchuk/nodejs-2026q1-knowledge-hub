import { describe, expect, it } from 'vitest';
import { chunkArticleText } from './chunk-text';

describe('chunkArticleText', () => {
  it('returns [] for empty or whitespace-only input', () => {
    expect(chunkArticleText('', 800, 200)).toEqual([]);
    expect(chunkArticleText('   \n\t  ', 800, 200)).toEqual([]);
  });

  it('returns a single chunk when text fits in chunkSize', () => {
    expect(chunkArticleText('hello', 10, 2)).toEqual(['hello']);
  });

  it('normalizes CRLF and trims outer whitespace', () => {
    expect(chunkArticleText('  a\r\nb  ', 10, 0)).toEqual(['a\nb']);
  });

  it('splits with overlap in a stable way', () => {
    const text = 'abcdefghij';
    const chunks = chunkArticleText(text, 4, 1);
    expect(chunks).toEqual(['abcd', 'defg', 'ghij']);
  });

  it('is deterministic for the same input', () => {
    const text = 'x'.repeat(2500);
    const a = chunkArticleText(text, 800, 200);
    const b = chunkArticleText(text, 800, 200);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(1);
  });

  it('throws when overlap >= chunkSize', () => {
    expect(() => chunkArticleText('abc', 3, 3)).toThrow(/overlap must be strictly less/);
  });
});
