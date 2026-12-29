/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
/**
 * 回归用例：Stage.vue 快捷键容器接线
 *
 * 问题现象：ScrollViewer 的 container 在 Stage 挂载时尚未就绪（首次为 null，之后才赋值）时，
 * 旧实现在 onMounted 里一次判断后就不再监听，导致快捷键容器永远不注册、快捷键无响应。
 * 修复 commit：0bf5e068 fix(editor): 修复快捷键偶发无响应与重复触发
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { mount } from '@vue/test-utils';

import Stage from '@editor/layouts/workspace/viewer/Stage.vue';
import { KeyBindingContainerKey } from '@editor/utils/keybinding-config';

const { containerRefHolder, stageInstance, stageHandlers } = vi.hoisted(() => {
  const handlers: Record<string, any[]> = {};
  // 测试环境不展开 overflow 缩写，这里用 data 属性模拟计算样式
  const fakeWindow = {
    getComputedStyle: (el: HTMLElement) => ({
      overflowX: el.dataset.overflowX ?? '',
      overflowY: el.dataset.overflowY ?? '',
    }),
  };
  return {
    containerRefHolder: { current: null as any },
    stageHandlers: handlers,
    stageInstance: {
      on: vi.fn((event: string, cb: any) => {
        handlers[event] = handlers[event] || [];
        handlers[event].push(cb);
      }),
      mount: vi.fn(),
      destroy: vi.fn(),
      setZoom: vi.fn(),
      select: vi.fn(),
      actionManager: {
        getElementFromPoint: vi.fn(async () => document.createElement('div')),
        getNextElementFromPoint: vi.fn(async () => document.createElement('div')),
      },
      renderer: {
        contentWindow: {
          document: { defaultView: fakeWindow as any, querySelector: vi.fn(() => null) },
        },
        getTargetElement: vi.fn(),
        getElementsFromPoint: vi.fn(() => [] as HTMLElement[]),
      },
      mask: { scrollTop: 0, scrollLeft: 0, page: null as HTMLElement | null },
    },
  };
});

vi.mock('@editor/hooks/use-stage', () => ({
  useStage: vi.fn(() => stageInstance),
}));

const editorService = {
  get: vi.fn(),
  set: vi.fn(),
  getNodeById: vi.fn(),
  getLayout: vi.fn(async () => 'relative'),
  add: vi.fn(),
  select: vi.fn(),
};
const uiService = { get: vi.fn(), set: vi.fn() };
const keybindingService = { registerEl: vi.fn(), unregisterEl: vi.fn() };
const stageOverlayService = { openOverlay: vi.fn() };

vi.mock('@editor/hooks', () => ({
  useServices: () => ({ editorService, uiService, keybindingService, stageOverlayService }),
}));

vi.mock('@editor/utils/config', () => ({
  getEditorConfig: vi.fn(),
}));

vi.mock('@editor/components/ScrollViewer.vue', async () => {
  const { defineComponent, h: createElement, ref } = await import('vue');
  return {
    default: defineComponent({
      name: 'ScrollViewer',
      props: ['width', 'height', 'wrapWidth', 'wrapHeight', 'zoom', 'correctionScrollSize'],
      setup(_p, { slots, expose }) {
        const container = ref<HTMLElement | null>(null);
        containerRefHolder.current = container;
        expose({ container });
        return () =>
          createElement('div', { class: 'fake-scroll-viewer' }, [
            slots.before?.(),
            slots.default?.(),
            slots.content?.(),
          ]);
      },
    }),
  };
});

vi.mock('@editor/layouts/workspace/viewer/NodeListMenu.vue', () => ({
  default: { name: 'NodeListMenu', setup: () => () => h('div') },
}));

vi.mock('@editor/layouts/workspace/viewer/StageOverlay.vue', () => ({
  default: { name: 'StageOverlay', setup: () => () => h('div', { class: 'fake-overlay' }) },
}));

vi.mock('@editor/layouts/workspace/viewer/ViewerMenu.vue', () => ({
  default: {
    name: 'ViewerMenu',
    props: ['isMultiSelect', 'stageContentMenu', 'customContentMenu'],
    setup(_p, { expose }) {
      expose({ show: vi.fn() });
      return () => h('div', { class: 'fake-viewer-menu' });
    },
  },
}));

vi.mock('@tmagic/utils', async () => {
  const actual = await vi.importActual<any>('@tmagic/utils');
  return {
    ...actual,
    getIdFromEl: () => (el: any) => el?.dataset?.id,
    calcValueByFontsize: vi.fn((_doc: any, v: number) => `${v}px`),
  };
});

vi.mock('@tmagic/stage', () => {
  const stageMock: any = vi.fn();
  return {
    default: stageMock,
    getOffset: vi.fn(() => ({ left: 0, top: 0 })),
  };
});

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = FakeResizeObserver;

beforeEach(() => {
  vi.clearAllMocks();
  Object.keys(stageHandlers).forEach((k) => delete stageHandlers[k]);
  stageInstance.mask.page = null;
  stageInstance.renderer.getElementsFromPoint.mockReturnValue([]);
  editorService.select.mockReset();
  uiService.get.mockImplementation((k: string) => {
    if (k === 'stageRect') return { width: 800, height: 600 };
    if (k === 'stageContainerRect') return { width: 800, height: 600 };
    if (k === 'zoom') return 1;
    return null;
  });
  editorService.get.mockImplementation((k: string) => {
    if (k === 'stageLoading') return false;
    if (k === 'nodes') return [{ id: 'n1' }];
    if (k === 'root') return { id: 'r', items: [{ id: 'p1' }] };
    if (k === 'page') return { id: 'p1' };
    if (k === 'node') return { id: 'n1' };
    return null;
  });
});

const mountIt = () =>
  mount(Stage, {
    props: {
      stageOptions: { runtimeUrl: 'http://x', containerHighlightClassName: 'highlight' },
      stageContentMenu: [],
      customContentMenu: (m: any) => m,
    } as any,
    attachTo: document.body,
  });

describe('Stage 快捷键容器接线回归', () => {
  test('ScrollViewer 容器挂载后才出现时注册快捷键容器，卸载时注销', async () => {
    const wrapper = mountIt();
    await nextTick();

    expect(keybindingService.registerEl).not.toHaveBeenCalled();

    const container = document.createElement('div');
    containerRefHolder.current.value = container;
    await nextTick();

    expect(keybindingService.registerEl).toHaveBeenCalledWith(KeyBindingContainerKey.STAGE, container);

    wrapper.unmount();
    expect(keybindingService.unregisterEl).toHaveBeenCalledWith(KeyBindingContainerKey.STAGE);
  });
});
