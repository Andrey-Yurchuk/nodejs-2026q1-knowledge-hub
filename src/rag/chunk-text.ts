export function chunkArticleText(
  raw: string,
  chunkSize: number,
  overlap: number,
): string[] {
  if (chunkSize < 1) {
    throw new Error('chunkSize must be at least 1');
  }
  if (overlap < 0) {
    throw new Error('overlap must be non-negative');
  }
  if (overlap >= chunkSize) {
    throw new Error('overlap must be strictly less than chunkSize');
  }

  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized.length) {
    return [];
  }

  if (normalized.length <= chunkSize) {
    return [normalized];
  }

  const step = chunkSize - overlap;
  const chunks: string[] = [];

  for (let i = 0; i < normalized.length; i += step) {
    const piece = normalized.slice(i, i + chunkSize);
    if (!piece.length) {
      break;
    }
    chunks.push(piece);
    if (i + chunkSize >= normalized.length) {
      break;
    }
  }

  return chunks;
}
