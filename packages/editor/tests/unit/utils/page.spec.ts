import { describe, expect, test } from 'vitest';

import { isSamePageItemsReorder } from '@editor/utils/page';

const page = {
  id: 'p1',
  type: 'page',
  style: { width: 375 },
  items: [
    { id: 'a', type: 'text' },
    { id: 'b', type: 'text' },
    { id: 'c', type: 'text' },
  ],
};

describe('isSamePageItemsReorder', () => {
  test('只调整 items 顺序时为真', () => {
    const next = {
      ...page,
      items: [page.items[2], page.items[0], page.items[1]],
    };
    expect(isSamePageItemsReorder(page, next)).toBe(true);
  });

  test('切页、改页面配置、增删或改子节点时为假', () => {
    expect(isSamePageItemsReorder(null, page)).toBe(false);
    expect(isSamePageItemsReorder(page, { ...page, id: 'p2' })).toBe(false);
    expect(isSamePageItemsReorder(page, { ...page, style: { width: 750 } })).toBe(false);
    expect(isSamePageItemsReorder(page, { ...page, items: page.items.slice(0, 2) })).toBe(false);
    expect(
      isSamePageItemsReorder(page, {
        ...page,
        items: [{ id: 'a', type: 'text', text: 'changed' }, page.items[1], page.items[2]],
      }),
    ).toBe(false);
    expect(isSamePageItemsReorder({ ...page, items: [] }, { ...page, items: [] })).toBe(false);
  });
});
