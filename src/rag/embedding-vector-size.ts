export const GEMINI_EMBEDDING_OUTPUT_DIMENSIONALITY = 768;

export function embeddingVectorSizeFromModel(_embeddingModel: string): number {
  return GEMINI_EMBEDDING_OUTPUT_DIMENSIONALITY;
}
