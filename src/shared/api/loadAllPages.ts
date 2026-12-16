import type { CursorPage } from './types';

const MAX_PAGES = 50;

/** 커서 페이지를 끝까지 읽는다 (안전을 위해 최대 50페이지) */
export async function loadAllPages<T>(
  load: (cursor: string | null) => Promise<CursorPage<T>>,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < MAX_PAGES; i += 1) {
    const page = await load(cursor);
    items.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return items;
}
