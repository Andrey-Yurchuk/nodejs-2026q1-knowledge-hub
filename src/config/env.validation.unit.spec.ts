import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  it('accepts defaults when RAG vars are absent', () => {
    expect(() => validateEnv({})).not.toThrow();
  });

  it('rejects overlap greater than or equal to chunk size', () => {
    expect(() =>
      validateEnv({
        RAG_CHUNK_SIZE: '100',
        RAG_CHUNK_OVERLAP: '100',
      }),
    ).toThrow(/RAG_CHUNK_OVERLAP must be strictly less than RAG_CHUNK_SIZE/);
  });

  it('accepts valid chunk settings', () => {
    expect(() =>
      validateEnv({
        RAG_CHUNK_SIZE: '800',
        RAG_CHUNK_OVERLAP: '200',
        RAG_CONVERSATION_MAX_MESSAGES: '10',
        RAG_VECTOR_DB_PROVIDER: 'qdrant',
      }),
    ).not.toThrow();
  });

  it('rejects unknown vector provider', () => {
    expect(() =>
      validateEnv({
        RAG_VECTOR_DB_PROVIDER: 'chroma',
      }),
    ).toThrow(/RAG_VECTOR_DB_PROVIDER must be one of/);
  });
});
