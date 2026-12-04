import type { Category } from '@/lib/services/catalogue.service';

export interface CategoryRow {
  category: Category;
  depth: number;
}

/** Catalogue media accepts hosted URLs and bundled preview images. */
export function isCatalogueImageUrl(value: string): boolean {
  if (/^\/images\/[a-z0-9/_-]+\.(avif|gif|jpe?g|png|webp)$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password
    );
  } catch {
    return false;
  }
}

/** Flatten the category list into a stable, depth-first tree. */
export function buildCategoryRows(categories: Category[]): CategoryRow[] {
  const children = new Map<string | null, Category[]>();
  const known = new Set(categories.map((category) => category.id));
  for (const category of categories) {
    const parentId = category.parentId && known.has(category.parentId) ? category.parentId : null;
    const bucket = children.get(parentId) ?? [];
    bucket.push(category);
    children.set(parentId, bucket);
  }
  for (const bucket of children.values()) {
    bucket.sort(
      (a, b) =>
        a.displayOrder - b.displayOrder ||
        a.nameTranslations.en.localeCompare(b.nameTranslations.en),
    );
  }

  const rows: CategoryRow[] = [];
  const visited = new Set<string>();
  const walk = (parentId: string | null, depth: number) => {
    for (const category of children.get(parentId) ?? []) {
      if (visited.has(category.id)) continue;
      visited.add(category.id);
      rows.push({ category, depth });
      walk(category.id, depth + 1);
    }
  };
  walk(null, 0);

  // Defensive: surface any category trapped in a cycle instead of dropping it.
  for (const category of categories) {
    if (!visited.has(category.id)) rows.push({ category, depth: 0 });
  }
  return rows;
}

/** Every descendant id, used to prevent selecting a category inside itself. */
export function categoryDescendantIds(categories: Category[], rootId: string): Set<string> {
  const result = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    for (const category of categories) {
      if (category.parentId === current && !result.has(category.id)) {
        result.add(category.id);
        stack.push(category.id);
      }
    }
  }
  return result;
}

export function categoryOptions(
  categories: Category[],
  excludeId?: string,
): Array<{ id: string; label: string }> {
  const excluded = new Set<string>();
  if (excludeId) {
    excluded.add(excludeId);
    for (const id of categoryDescendantIds(categories, excludeId)) excluded.add(id);
  }
  return buildCategoryRows(categories)
    .filter(({ category }) => !excluded.has(category.id))
    .map(({ category, depth }) => ({
      id: category.id,
      label: `${'— '.repeat(depth)}${category.nameTranslations.en}`,
    }));
}

export function categoryLabel(categories: Category[], id: string | null): string {
  if (!id) return 'Root';
  return categories.find((category) => category.id === id)?.nameTranslations.en ?? 'Unknown';
}
