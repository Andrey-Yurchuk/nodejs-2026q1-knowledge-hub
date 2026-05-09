import { v5 as uuidv5 } from 'uuid';

const UUID_NAMESPACE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidRagChunkPointNamespace(value: string): boolean {
  return UUID_NAMESPACE_RE.test(value.trim());
}

function resolveRagChunkPointNamespace(): string {
  const raw = process.env.RAG_CHUNK_POINT_NAMESPACE?.trim();
  if (!raw || !isValidRagChunkPointNamespace(raw)) {
    throw new Error(
      'RAG_CHUNK_POINT_NAMESPACE is missing or invalid (must be a UUID; set it in .env — see .env.example).',
    );
  }
  return raw;
}

export function ragChunkPointId(articleId: string, chunkIndex: number): string {
  return uuidv5(`${articleId}:${chunkIndex}`, resolveRagChunkPointNamespace());
}
