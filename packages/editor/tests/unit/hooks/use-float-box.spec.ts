/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';

import { useFloatBox } from '@editor/hooks/use-float-box';
import { SIDE_BAR_FLOAT_BOX_STORAGE_KEY } from '@editor/utils/const';

const storageService = {
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
};

const setup = (
  slideKeys: ReturnType<typeof computed<string[]>>,
  options: { cached?: any; ui?: any; withoutDefaultSize?: boolean } = {},
) => {
  storageService.getItem.mockReturnValue(options.cached ?? null);
  let captured: any;
  const comp = defineComponent({
    setup() {
      captured = options.withoutDefaultSize
        ? useFloatBox(slideKeys)
        : useFloatBox(slideKeys, () => ({ width: 300, height: 400 }));
      return () => h('div');
    },
  });
  const wrapper = mount(comp, {
    global: {
      provide: {
        services: {
          uiService: options.ui || {
            get: (k: string) => (k === 'navMenuRect' ? { top: 5, height: 10 } : undefined),
          },
          storageService,
        },
      },
    },
  });
  return { wrapper, ...captured } as any;
};

describe('useFloatBox', () => {
  test('初始化为每个 key 创建状态', () => {
    const keys = computed(() => ['a', 'b']);
    const { floatBoxStates } = setup(keys);
    expect(floatBoxStates.value.a).toMatchObject({ status: false, top: 0, left: 0 });
    expect(floatBoxStates.value.b).toMatchObject({ status: false, top: 0, left: 0 });
  });

  test('从缓存恢复浮动窗口状态与几何', () => {
    const keys = computed(() => ['a']);
    const { floatBoxStates } = setup(keys, {
      cached: { a: { status: true, left: 100, top: 80, width: 400, height: 300 } },
      ui: {
        get: (k: string) => {
          if (k === 'frameworkRect') return { width: 1000, height: 800, left: 0, top: 0 };
          if (k === 'navMenuRect') return { top: 0, height: 40 };
          return undefined;
        },
      },
    });
    expect(floatBoxStates.value.a).toMatchObject({
      status: true,
      left: 100,
      top: 80,
      width: 400,
      height: 300,
    });
  });

  test('缓存超出可视区域时收敛到浏览器可视区域', () => {
    Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: 300 });
    Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: 200 });
    const keys = computed(() => ['a']);
    const { floatBoxStates } = setup(keys, {
      cached: { a: { status: true, left: 800, top: 600, width: 500, height: 400 } },
    });
    expect(floatBoxStates.value.a).toMatchObject({ left: 0, top: 0, width: 300, height: 200 });
    Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: 768 });
  });

  test('状态变化写入缓存', async () => {
    const keys = computed(() => ['a']);
    const { floatBoxStates } = setup(keys);
    floatBoxStates.value.a.status = true;
    await nextTick();
    expect(storageService.setItem).toHaveBeenCalledWith(
      SIDE_BAR_FLOAT_BOX_STORAGE_KEY,
      expect.objectContaining({ a: expect.objectContaining({ status: true }) }),
      { protocol: 'json' },
    );
  });

  test('未拖拽时 dragend 不会修改状态', () => {
    const keys = computed(() => ['a']);
    const { floatBoxStates, dragendHandler } = setup(keys);
    dragendHandler('a', { clientX: 100, clientY: 100 } as any);
    expect(floatBoxStates.value.a.status).toBe(false);
  });

  test('拖拽距离超过阈值时打开 float box', () => {
    const keys = computed(() => ['a']);
    const { floatBoxStates, dragstartHandler, dragendHandler } = setup(keys);
    dragstartHandler({ clientX: 0, clientY: 0 } as any);
    dragendHandler('a', { clientX: 50, clientY: 50 } as any);
    expect(floatBoxStates.value.a).toMatchObject({ status: true, top: 15, left: 50 });
  });

  test('拖拽距离不足时不会打开', () => {
    const keys = computed(() => ['a']);
    const { floatBoxStates, dragstartHandler, dragendHandler } = setup(keys);
    dragstartHandler({ clientX: 10, clientY: 10 } as any);
    dragendHandler('a', { clientX: 12, clientY: 12 } as any);
    expect(floatBoxStates.value.a.status).toBe(false);
  });

  test('showingBoxKeys 反映当前打开状态', async () => {
    const keys = computed(() => ['a', 'b']);
    const { floatBoxStates, showingBoxKeys } = setup(keys);
    floatBoxStates.value.a.status = true;
    await nextTick();
    expect(showingBoxKeys.value).toContain('a');
  });

  test('slideKeys 增加时补齐状态', async () => {
    const keys = ref<string[]>(['a']);
    const { floatBoxStates } = setup(computed(() => keys.value));
    keys.value = ['a', 'b'];
    await nextTick();
    expect(floatBoxStates.value.b).toBeDefined();
  });

  test('未传 getDefaultSize 时默认宽高为 0', () => {
    const { floatBoxStates } = setup(
      computed(() => ['a']),
      { withoutDefaultSize: true },
    );
    expect(floatBoxStates.value.a).toMatchObject({ width: 0, height: 0 });
  });

  test('拖拽中 dragover 阻止默认行为，blur 后重置拖拽状态，卸载后移除监听', () => {
    const { wrapper, floatBoxStates, dragstartHandler, dragendHandler } = setup(computed(() => ['a']));
    const dragover = () => {
      const event = new Event('dragover', { cancelable: true });
      document.body.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(dragover()).toBe(false);
    dragstartHandler({ clientX: 0, clientY: 0 } as any);
    expect(dragover()).toBe(true);

    globalThis.dispatchEvent(new Event('blur'));
    expect(dragover()).toBe(false);
    dragendHandler('a', { clientX: 50, clientY: 50 } as any);
    expect(floatBoxStates.value.a.status).toBe(false);

    dragstartHandler({ clientX: 0, clientY: 0 } as any);
    wrapper.unmount();
    expect(dragover()).toBe(false);
  });

  test('浏览器变小时收敛已打开的浮窗', async () => {
    const { floatBoxStates } = setup(
      computed(() => ['a']),
      {
        cached: { a: { status: true, left: 600, top: 200, width: 400, height: 500 } },
      },
    );
    expect(floatBoxStates.value.a).toMatchObject({ left: 600, top: 200, width: 400, height: 500 });

    Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: 400 });
    Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: 300 });
    globalThis.dispatchEvent(new Event('resize'));
    await nextTick();
    expect(floatBoxStates.value.a).toMatchObject({ left: 0, top: 0, width: 400, height: 300 });

    Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: 768 });
  });
});
