import { expect, test } from 'vitest';

import { NodeType } from '@tmagic/schema';

import App from '../../src/App';

// 容器 0 被当作未指定，导致取到其他页面片的节点，或在严格模式下找不到节点。
// 修复：fix(core): honor page fragment container ID 0 in getNode
test.each([false, true])('getNode 按容器 ID 0 定位同一页面片的第二个实例（strict=%s）', (strict) => {
  const app = new App({
    disabledFlexible: true,
    config: {
      type: NodeType.ROOT,
      id: 'app',
      items: [
        {
          type: NodeType.PAGE,
          id: 'page',
          items: [
            { type: 'page-fragment-container', id: 7, pageFragmentId: 'card' },
            { type: 'page-fragment-container', id: 0, pageFragmentId: 'card' },
          ],
        },
        { type: NodeType.PAGE_FRAGMENT, id: 'card', items: [{ type: 'text', id: 'price' }] },
      ],
    },
  });

  try {
    const price = app.pageFragments.get(0)?.getNode('price');
    expect(price).toBeDefined();
    expect(app.getNode('price', { pageFragmentContainerId: 0, strict })).toBe(price);

    app.deletePageFragment(0);
    expect(app.getNode('price', { pageFragmentContainerId: 0, strict })).toBeUndefined();
  } finally {
    app.destroy();
  }
});
