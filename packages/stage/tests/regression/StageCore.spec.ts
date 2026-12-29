/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';

import { setIdToEl } from '@tmagic/core';

import { RenderType } from '../../src/const';
import StageCore from '../../src/StageCore';

vi.mock('moveable-helper', () => ({
  default: {
    create: () => ({
      clear: vi.fn(),
      onResizeStart: vi.fn(),
      onResize: vi.fn(),
      onDragStart: vi.fn(),
      onDrag: vi.fn(),
      onRotateStart: vi.fn(),
      onRotate: vi.fn(),
      onScaleStart: vi.fn(),
      onScale: vi.fn(),
      getFrame: vi.fn(() => ({ get: vi.fn(() => 'transform(1)') })),
      getUpdatedElRect: vi.fn(() => ({ left: 0, top: 0, width: 100, height: 100 })),
    }),
  },
}));

vi.mock('moveable', () => ({
  default: class MockMoveable {
    on() {
      return this;
    }
    destroy() {}
    updateRect() {}
    updateTarget() {}
    dragStart() {}
  },
}));

vi.mock('@scena/guides', () => ({
  default: class MockGuides {
    on = vi.fn();
    off = vi.fn();
    destroy = vi.fn();
    resize = vi.fn();
    setState = vi.fn();
    scroll = vi.fn();
    scrollGuides = vi.fn();
  },
}));

vi.mock('@zumer/snapdom', () => ({
  snapdom: vi.fn(async () => ({
    toPng: vi.fn(async () => 'png-data'),
  })),
}));

afterEach(() => {
  globalThis.document.body.innerHTML = '';
  vi.clearAllMocks();
});

type ResizeWatch = {
  el: Element;
  callback: ResizeObserverCallback;
  connected: boolean;
};

const stubResizeObserver = () => {
  const watches: ResizeWatch[] = [];
  const originalResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    private owned: ResizeWatch[] = [];
    constructor(private callback: ResizeObserverCallback) {}
    observe(el: Element) {
      const watch = { el, callback: this.callback, connected: true };
      this.owned.push(watch);
      watches.push(watch);
    }
    unobserve() {}
    disconnect() {
      this.owned.forEach((watch) => {
        watch.connected = false;
      });
    }
  } as any;
  return {
    watches,
    restore: () => {
      globalThis.ResizeObserver = originalResizeObserver;
    },
  };
};

/**
 * 缺陷回归：清空选中后旧选中元素的 ResizeObserver 未断开，迟到的尺寸回调可能
 * 刷新已经不属于当前选中的选框。
 * 修复 commit: 2ff7e85d fix(stage): ignore stale resize updates after selection changes (issue #666)
 */
describe('StageCore 清空选中后旧 ResizeObserver 失效（issue #666）', () => {
  test('清空选中会断开旧尺寸监听，迟到回调不再刷新 moveable', async () => {
    vi.useFakeTimers();
    const { watches, restore } = stubResizeObserver();

    const host = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(host);
    const page = globalThis.document.createElement('div');
    page.className = 'magic-ui-page';
    setIdToEl()(page, 'page_1');
    page.style.cssText = 'position:relative;width:375px;height:667px;';

    const stage = new StageCore({
      renderType: RenderType.NATIVE,
      disabledRule: true,
      render: async () => page,
    });

    try {
      await stage.mount(host);
      stage.renderer?.getMagicApi().onRuntimeReady({
        add: vi.fn(),
        remove: vi.fn(),
        update: vi.fn(),
        select: vi.fn(async () => undefined),
      } as any);

      const node = globalThis.document.createElement('div');
      setIdToEl()(node, 'img-node');
      node.style.cssText = 'position:absolute;';
      let width = 10;
      let height = 10;
      Object.defineProperty(node, 'offsetWidth', { get: () => width });
      Object.defineProperty(node, 'offsetHeight', { get: () => height });
      page.appendChild(node);
      await stage.select('img-node');

      const spy = vi.spyOn(stage.actionManager!, 'updateMoveable');
      await stage.update({ config: { id: 'img-node' } } as any);
      vi.advanceTimersByTime(10);

      const watch = watches.filter((item) => item.connected).at(-1)!;
      expect(watch.el).toBe(node);
      spy.mockClear();

      // 清空选中：目标元素不存在，select 最终把选中态置空
      const pending = stage.select('missing-node');
      await vi.advanceTimersByTimeAsync(1000);
      await pending;

      expect(stage.actionManager?.getSelectedEl()).toBeNull();
      expect(watch.connected).toBe(false);

      // 迟到的尺寸回调不能再去刷新选框
      width = 120;
      height = 90;
      watch.callback([] as any, {} as any);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      restore();
      vi.useRealTimers();
      stage.destroy();
    }
  });
});
