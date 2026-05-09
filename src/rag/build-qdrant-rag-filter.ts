import type { Schemas } from '@qdrant/js-client-rest';

export type RagVectorSearchFilter = {
  articleStatus?: 'draft' | 'published' | 'archived';
  categoryId?: string;
  tags?: string[];
};

export function buildQdrantRagFilter(
  f: RagVectorSearchFilter | undefined,
): Schemas['Filter'] | undefined {
  if (!f) {
    return undefined;
  }
  const must: Schemas['Condition'][] = [];
  if (f.articleStatus) {
    must.push({
      key: 'articleStatus',
      match: { value: f.articleStatus },
    });
  }
  if (f.categoryId) {
    must.push({
      key: 'categoryId',
      match: { value: f.categoryId },
    });
  }
  if (f.tags?.length) {
    for (const tagId of f.tags) {
      must.push({
        key: 'tagIds',
        match: { value: tagId },
      });
    }
  }
  if (!must.length) {
    return undefined;
  }
  return { must };
}
