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

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick, shallowRef } from 'vue';
import { mount } from '@vue/test-utils';

import { useElementRect } from '@editor/hooks/use-element-rect';

const observers: FakeResizeObserver[] = [];

class FakeResizeObserver {
  public observed = new Set<any>();
  public disconnected = false;

  constructor(public cb: () => void) {
    observers.push(this);
  }

  public observe(el: any) {
    this.observed.add(el);
  }

  public unobserve(el: any) {
    this.observed.delete(el);
  }

  public disconnect() {
    this.disconnected = true;
  }
}

(globalThis as any).ResizeObserver = FakeResizeObserver;

const createEl = (left: number) => ({ getBoundingClientRect: () => ({ left, width: left * 2 }) }) as any;

const setup = () => {
  // 用 shallowRef 保持元素原始引用，ref() 会把对象包成 reactive 代理
  const el = shallowRef<HTMLElement | null>(null);
  const onRect = vi.fn();
  let captured: ReturnType<typeof useElementRect> | undefined;

  const wrapper = mount(
    defineComponent({
      setup() {
        captured = useElementRect(() => el.value, onRect);
        return () => h('div');
      },
    }),
  );

  return {
    wrapper,
    el,
    onRect,
    get captured() {
      return captured!;
    },
  };
};

describe('useElementRect', () => {
  beforeEach(() => {
    observers.length = 0;
    vi.clearAllMocks();
  });

  test('元素出现时首测一次并开始观察', async () => {
    const { el, onRect } = setup();
    expect(onRect).not.toHaveBeenCalled();

    el.value = createEl(100);
    await nextTick();

    expect(onRect).toHaveBeenCalledTimes(1);
    expect(onRect).toHaveBeenCalledWith({ left: 100, width: 200 });
    expect(observers[0].observed.size).toBe(1);
  });

  test('ResizeObserver 回调触发重测', async () => {
    const { el, onRect } = setup();
    el.value = createEl(100);
    await nextTick();

    observers[0].cb();

    expect(onRect).toHaveBeenCalledTimes(2);
  });

  test('元素被替换时取消观察旧元素', async () => {
    const { el } = setup();
    const first = createEl(100);
    el.value = first;
    await nextTick();

    const second = createEl(300);
    el.value = second;
    await nextTick();

    expect(observers[0].observed.has(first)).toBe(false);
    expect(observers[0].observed.has(second)).toBe(true);
  });

  test('元素为 null 时不测量', async () => {
    const { el, onRect, captured } = setup();

    el.value = null;
    await nextTick();
    captured.measure();

    expect(onRect).not.toHaveBeenCalled();
  });

  test('measure 手动重测', async () => {
    const { el, onRect, captured } = setup();
    el.value = createEl(100);
    await nextTick();

    captured.measure();

    expect(onRect).toHaveBeenCalledTimes(2);
  });

  test('卸载时断开观察', async () => {
    const { wrapper, el } = setup();
    el.value = createEl(100);
    await nextTick();

    wrapper.unmount();

    expect(observers[0].disconnected).toBe(true);
  });
});
