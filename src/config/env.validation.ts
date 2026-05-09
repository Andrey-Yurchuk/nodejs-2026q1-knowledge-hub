const ALLOWED_VECTOR_PROVIDERS = new Set(['qdrant']);

const UUID_NAMESPACE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parsePositiveInt(
  raw: unknown,
  fallback: number,
  name: string,
): { value: number; error?: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { value: fallback };
  }
  const n = parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(n)) {
    return { value: fallback, error: `${name} must be a finite integer` };
  }
  return { value: n };
}

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const errors: string[] = [];

  const chunkSizeParsed = parsePositiveInt(
    config.RAG_CHUNK_SIZE,
    800,
    'RAG_CHUNK_SIZE',
  );
  if (chunkSizeParsed.error) {
    errors.push(chunkSizeParsed.error);
  }
  const overlapParsed = parsePositiveInt(
    config.RAG_CHUNK_OVERLAP,
    200,
    'RAG_CHUNK_OVERLAP',
  );
  if (overlapParsed.error) {
    errors.push(overlapParsed.error);
  }

  const chunkSize = chunkSizeParsed.value;
  const overlap = overlapParsed.value;

  if (chunkSize < 1) {
    errors.push('RAG_CHUNK_SIZE must be at least 1');
  }
  if (overlap < 0) {
    errors.push('RAG_CHUNK_OVERLAP must be non-negative');
  }
  if (overlap >= chunkSize) {
    errors.push('RAG_CHUNK_OVERLAP must be strictly less than RAG_CHUNK_SIZE');
  }

  const maxMsgParsed = parsePositiveInt(
    config.RAG_CONVERSATION_MAX_MESSAGES,
    20,
    'RAG_CONVERSATION_MAX_MESSAGES',
  );
  if (maxMsgParsed.error) {
    errors.push(maxMsgParsed.error);
  }
  if (maxMsgParsed.value < 1) {
    errors.push('RAG_CONVERSATION_MAX_MESSAGES must be at least 1');
  }

  const providerRaw = String(
    config.RAG_VECTOR_DB_PROVIDER ?? 'qdrant',
  ).toLowerCase();
  if (!ALLOWED_VECTOR_PROVIDERS.has(providerRaw)) {
    errors.push(
      `RAG_VECTOR_DB_PROVIDER must be one of: ${[...ALLOWED_VECTOR_PROVIDERS].join(', ')}`,
    );
  }

  const nsRaw = config.RAG_CHUNK_POINT_NAMESPACE;
  if (nsRaw === undefined || nsRaw === null || String(nsRaw).trim() === '') {
    errors.push(
      'RAG_CHUNK_POINT_NAMESPACE is required (UUID v5 namespace for RAG point ids; see .env.example)',
    );
  } else if (!UUID_NAMESPACE_RE.test(String(nsRaw).trim())) {
    errors.push('RAG_CHUNK_POINT_NAMESPACE must be a valid UUID (RFC)');
  }

  if (errors.length) {
    throw new Error(`Invalid environment configuration: ${errors.join('; ')}`);
  }

  return config;
}
