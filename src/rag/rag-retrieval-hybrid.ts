import type { RagVectorHit } from './rag-vector-store.service';

export function chunkDedupeKey(hit: RagVectorHit): string {
  return `${hit.articleId}:${hit.chunkIndex}`;
}

export function reciprocalRankMerge(
  lists: RagVectorHit[][],
  k: number,
): RagVectorHit[] {
  const rrf = new Map<string, number>();
  const best = new Map<string, RagVectorHit>();
  for (const list of lists) {
    list.forEach((h, i) => {
      const key = chunkDedupeKey(h);
      rrf.set(key, (rrf.get(key) ?? 0) + 1 / (k + i + 1));
      const prev = best.get(key);
      if (!prev || (h.score ?? 0) > (prev.score ?? 0)) {
        best.set(key, h);
      }
    });
  }
  return [...rrf.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => best.get(key)!)
    .filter(Boolean);
}

function tokenSet(text: string): Set<string> {
  const m = text.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  return new Set(m ?? []);
}

export function lexicalOverlapRatio(query: string, chunk: string): number {
  const q = tokenSet(query);
  if (!q.size) {
    return 0;
  }
  const c = tokenSet(chunk);
  let inter = 0;
  for (const t of q) {
    if (c.has(t)) {
      inter += 1;
    }
  }
  return inter / q.size;
}

export function rerankByLexicalOverlap(
  query: string,
  hits: RagVectorHit[],
  outLimit: number,
  alpha: number,
): RagVectorHit[] {
  const scored = hits.map((h) => {
    const o = lexicalOverlapRatio(query, h.chunk);
    const base = h.score ?? 0;
    const sim = Math.min(1, base * (1 + alpha * o));
    return { h: { ...h, score: sim }, sim };
  });
  scored.sort((a, b) => b.sim - a.sim);
  return scored.slice(0, outLimit).map((x) => x.h);
}
