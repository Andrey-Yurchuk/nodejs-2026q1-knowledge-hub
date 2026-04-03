export type ListQueryLike = {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
};

export function formatListResult<T>(
  items: T[],
  query: ListQueryLike,
  sortAccessors: Record<string, (item: T) => string | number>,
): T[] | { total: number; page: number; limit: number; data: T[] } {
  const list = [...items];
  const sortKey = query.sortBy;
  if (sortKey && sortAccessors[sortKey]) {
    const getVal = sortAccessors[sortKey];
    const mult = query.order === 'desc' ? -1 : 1;
    list.sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va < vb) return -1 * mult;
      if (va > vb) return 1 * mult;
      return 0;
    });
  }

  const wantsPagination = query.page !== undefined || query.limit !== undefined;
  if (!wantsPagination) {
    return list;
  }

  const page = query.page ?? 1;
  const limit = query.limit ?? 10;
  const total = list.length;
  const start = (page - 1) * limit;
  const data = list.slice(start, start + limit);
  return { total, page, limit, data };
}
