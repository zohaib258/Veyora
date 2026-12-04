import type { PaginatedResponse } from './services/catalogue.service';

export async function collectPages<T>(
  load: (page: number) => Promise<PaginatedResponse<T>>,
): Promise<T[]> {
  const first = await load(1);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => load(index + 2)),
  );
  return [first, ...rest].flatMap((page) => page.data);
}
