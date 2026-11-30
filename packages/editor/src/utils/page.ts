import { isEqual, omit } from 'lodash-es';

import type { MNode } from '@tmagic/core';

type PageLike =
  | {
      id?: unknown;
      items?: MNode[];
    }
  | null
  | undefined;

/**
 * 页面 id 和页面自身配置都没变，只是 items 换了顺序。
 * 这种更新来自子节点排序，不是切页，也不是改页面配置。
 */
export const isSamePageItemsReorder = (prev: PageLike, next: PageLike): boolean => {
  if (!prev || !next || `${prev.id}` !== `${next.id}`) return false;
  if (!isEqual(omit(prev, 'items'), omit(next, 'items'))) return false;

  const prevItems = prev.items ?? [];
  const nextItems = next.items ?? [];
  if (!prevItems.length || prevItems.length !== nextItems.length) return false;

  const used = new Set<number>();
  return nextItems.every((item) => {
    const index = prevItems.findIndex((prevItem, itemIndex) => !used.has(itemIndex) && isEqual(prevItem, item));
    if (index < 0) return false;
    used.add(index);
    return true;
  });
};
