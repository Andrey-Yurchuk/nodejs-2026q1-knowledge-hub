import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.validation';

const NS = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('validateEnv', () => {
  it('rejects when RAG_CHUNK_POINT_NAMESPACE is missing', () => {
    expect(() => validateEnv({})).toThrow(/RAG_CHUNK_POINT_NAMESPACE is required/);
  });

  it('rejects overlap greater than or equal to chunk size', () => {
    expect(() =>
      validateEnv({
        RAG_CHUNK_POINT_NAMESPACE: NS,
        RAG_CHUNK_SIZE: '100',
        RAG_CHUNK_OVERLAP: '100',
      }),
    ).toThrow(/RAG_CHUNK_OVERLAP must be strictly less than RAG_CHUNK_SIZE/);
  });

  it('accepts valid chunk settings', () => {
    expect(() =>
      validateEnv({
        RAG_CHUNK_POINT_NAMESPACE: NS,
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
        RAG_CHUNK_POINT_NAMESPACE: NS,
        RAG_VECTOR_DB_PROVIDER: 'chroma',
      }),
    ).toThrow(/RAG_VECTOR_DB_PROVIDER must be one of/);
  });

  it('rejects invalid RAG_CHUNK_POINT_NAMESPACE', () => {
    expect(() =>
      validateEnv({
        RAG_CHUNK_POINT_NAMESPACE: 'not-a-uuid',
        RAG_CHUNK_SIZE: '800',
        RAG_CHUNK_OVERLAP: '200',
      }),
    ).toThrow(/RAG_CHUNK_POINT_NAMESPACE must be a valid UUID/);
  });

  it('accepts valid RAG_CHUNK_POINT_NAMESPACE', () => {
    expect(() =>
      validateEnv({
        RAG_CHUNK_POINT_NAMESPACE: NS,
        RAG_CHUNK_SIZE: '800',
        RAG_CHUNK_OVERLAP: '200',
      }),
    ).not.toThrow();
  });
});
