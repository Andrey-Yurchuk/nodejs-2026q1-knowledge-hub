export function embeddingVectorSizeFromModel(embeddingModel: string): number {
  const m = embeddingModel.replace(/^models\//, '').trim().toLowerCase();
  if (m === 'text-embedding-004') {
    return 768;
  }
  return 768;
}
