/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick, reactive } from 'vue';
import { mount } from '@vue/test-utils';

import Framework from '@editor/layouts/Framework.vue';

const editorService = {
  get: vi.fn(),
  set: vi.fn(),
};
const uiService = {
  get: vi.fn(),
  set: vi.fn(),
};
const storageService = {
  getItem: vi.fn(),
  setItem: vi.fn(),
};

vi.mock('@editor/hooks/use-services', () => ({
  useServices: () => ({ editorService, uiService, storageService }),
}));

vi.mock('@editor/utils/config', () => ({
  getEditorConfig: vi.fn(() => (s: string) => JSON.parse(s)),
}));

vi.mock('@editor/components/SplitView.vue', () => ({
  default: defineComponent({
    name: 'SplitView',
    props: ['left', 'right', 'minLeft', 'minRight', 'minCenter', 'width'],
    emits: ['change'],
    setup(p, { slots, expose, emit }) {
      expose({ updateWidth: vi.fn() });
      return () =>
        h(
          'div',
          {
            class: 'fake-split-view',
            'data-left': p.left,
            'data-right': p.right,
            'data-min-left': p.minLeft,
            'data-min-right': p.minRight,
          },
          [
            slots.left?.(),
            slots.center?.(),
            slots.right?.(),
            h('button', {
              class: 'change-btn',
              onClick: () => emit('change', { left: 100, right: 200, center: 600 }),
            }),
          ],
        );
    },
  }),
}));

vi.mock('@editor/layouts/CodeEditor.vue', () => ({
  default: defineComponent({
    name: 'CodeEditor',
    props: ['initValues', 'options'],
    emits: ['save'],
    setup(_p, { emit }) {
      return () => h('div', { class: 'fake-code-editor', onClick: () => emit('save', '{"id":"x"}') });
    },
  }),
}));

vi.mock('@editor/layouts/AddPageBox.vue', () => ({
  default: defineComponent({
    name: 'AddPageBox',
    props: ['disabledPageFragment'],
    setup() {
      return () => h('div', { class: 'fake-add-page-box' });
    },
  }),
}));

vi.mock('@editor/layouts/page-bar/PageBar.vue', () => ({
  default: defineComponent({
    name: 'PageBar',
    props: ['disabledPageFragment'],
    setup(_p, { slots }) {
      return () =>
        h('div', { class: 'fake-page-bar' }, [
          slots['page-bar-add-button']?.(),
          slots['page-bar-title']?.({ page: { id: 'p1' } }),
          slots['page-bar-popover']?.({ page: { id: 'p1' } }),
          slots['page-list-popover']?.({ list: [] }),
        ]);
    },
  }),
}));

class FakeResizeObserver {
  cb: any;
  constructor(cb: any) {
    this.cb = cb;
  }
  observe(el: any) {
    this.cb(
      [
        {
          contentRect: { width: 1000, height: 800, left: 0, top: 0 },
          target: { getBoundingClientRect: () => ({ left: 12, top: 34 }) },
        },
      ],
      this,
    );
    void el;
  }
  disconnect() {}
}
(globalThis as any).ResizeObserver = FakeResizeObserver;

beforeEach(() => {
  vi.clearAllMocks();
  uiService.set.mockImplementation(() => undefined);
  storageService.getItem.mockImplementation(() => 0);
  uiService.get.mockImplementation((k: string) => {
    if (k === 'columnWidth') return { left: 200, center: 600, right: 200 };
    if (k === 'showSrc') return false;
    if (k === 'frameworkRect') return { width: 1000, height: 800 };
    if (k === 'hideSlideBar') return false;
    if (k === 'minLeftColumnWidth') return 100;
    if (k === 'minCenterColumnWidth') return 300;
    if (k === 'minRightColumnWidth') return 100;
    return null;
  });
  editorService.get.mockImplementation((k: string) => {
    if (k === 'root') return { items: [] };
    if (k === 'page') return { id: 'p1' };
    if (k === 'pageLength') return 1;
    return null;
  });
});

describe('Framework', () => {
  test('渲染 SplitView 与 PageBar', () => {
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    expect(wrapper.find('.fake-split-view').exists()).toBe(true);
    expect(wrapper.find('.fake-page-bar').exists()).toBe(true);
  });

  test('frameworkRect 使用视口坐标', () => {
    mount(Framework, { props: { disabledPageFragment: false } as any });
    expect(uiService.set).toHaveBeenCalledWith('frameworkRect', {
      width: 1000,
      height: 800,
      left: 12,
      top: 34,
    });
  });

  test('page 为空时显示 AddPageBox', () => {
    editorService.get.mockImplementation((k: string) => (k === 'page' ? null : { items: [] }));
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    expect(wrapper.find('.fake-add-page-box').exists()).toBe(true);
  });

  test('showSrc 时显示 CodeEditor', () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'showSrc') return true;
      if (k === 'columnWidth') return { left: 0, center: 0, right: 0 };
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      return null;
    });
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    expect(wrapper.find('.fake-code-editor').exists()).toBe(true);
  });

  test('CodeEditor save 调用 editorService.set("root")', async () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'showSrc') return true;
      if (k === 'columnWidth') return { left: 0, center: 0, right: 0 };
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      return null;
    });
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    await wrapper.find('.fake-code-editor').trigger('click');
    expect(editorService.set).toHaveBeenCalledWith('root', { id: 'x' }, { historySource: 'root-code' });
  });

  test('SplitView change 写入 uiService 和 storage', async () => {
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    await wrapper.find('.change-btn').trigger('click');
    expect(uiService.set).toHaveBeenCalledWith('columnWidth', { left: 100, right: 200, center: 600 });
    expect(storageService.setItem).toHaveBeenCalled();
  });

  test('所有左侧 tab 拖出后隐藏左栏但保留 sidebar 浮动面板，恢复时还原宽度', async () => {
    const uiState = reactive({
      hideSlideBar: false,
      columnWidth: { left: 200, center: 600, right: 200 },
    });
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return uiState.columnWidth;
      if (k === 'hideSlideBar') return uiState.hideSlideBar;
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'minLeftColumnWidth') return 100;
      if (k === 'minCenterColumnWidth') return 300;
      if (k === 'minRightColumnWidth') return 100;
      return null;
    });
    uiService.set.mockImplementation((key: string, value: any) => {
      if (key === 'columnWidth') uiState.columnWidth = value;
    });
    storageService.getItem.mockImplementation((key: string) => (key.includes('Left') ? 280 : 0));

    const wrapper = mount(Framework, {
      props: { disabledPageFragment: false } as any,
      slots: { sidebar: '<i class="s-sidebar"></i>' },
    });

    expect(wrapper.find('.s-sidebar').exists()).toBe(true);
    expect(wrapper.find('.fake-split-view').attributes('data-left')).toBe('200');
    expect(wrapper.find('.fake-split-view').attributes('data-min-left')).toBe('100');

    uiState.hideSlideBar = true;
    await nextTick();
    const hiddenAttrs = wrapper.find('.fake-split-view').attributes();
    expect(hiddenAttrs['data-left']).toBe('0');
    expect(hiddenAttrs['data-min-left']).toBe('0');
    expect(wrapper.find('.s-sidebar').exists()).toBe(true);

    await wrapper.find('.change-btn').trigger('click');
    expect(storageService.setItem).not.toHaveBeenCalledWith(expect.stringContaining('Left'), 100, expect.anything());

    uiState.hideSlideBar = false;
    await nextTick();
    expect(wrapper.find('.fake-split-view').attributes('data-left')).toBe('280');
    expect(wrapper.find('.fake-split-view').attributes('data-min-left')).toBe('100');
    expect(wrapper.find('.s-sidebar').exists()).toBe(true);
    wrapper.unmount();
  });

  test('属性面板浮动后隐藏右栏但保留属性面板浮动窗口，恢复时还原宽度', async () => {
    const uiState = reactive({
      columnWidth: { left: 200, center: 600, right: 200 },
    });
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return uiState.columnWidth;
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'minLeftColumnWidth') return 100;
      if (k === 'minCenterColumnWidth') return 300;
      if (k === 'minRightColumnWidth') return 100;
      return null;
    });
    uiService.set.mockImplementation((key: string, value: any) => {
      if (key === 'columnWidth') uiState.columnWidth = value;
    });
    storageService.getItem.mockImplementation((key: string) => (key.includes('Right') ? 380 : 0));

    const wrapper = mount(Framework, {
      props: { disabledPageFragment: false } as any,
      slots: { 'props-panel': '<i class="s-props-panel"></i>' },
    });

    expect(wrapper.find('.s-props-panel').exists()).toBe(true);
    expect(wrapper.find('.fake-split-view').attributes('data-right')).toBe('200');
    expect(wrapper.find('.fake-split-view').attributes('data-min-right')).toBe('100');

    uiState.columnWidth.right = 0;
    await nextTick();
    const hiddenAttrs = wrapper.find('.fake-split-view').attributes();
    expect(hiddenAttrs['data-right']).toBe('0');
    expect(hiddenAttrs['data-min-right']).toBe('0');
    expect(wrapper.find('.s-props-panel').exists()).toBe(true);

    await wrapper.find('.change-btn').trigger('click');
    expect(storageService.setItem).not.toHaveBeenCalledWith(expect.stringContaining('Right'), 200, expect.anything());

    uiState.columnWidth.right = 380;
    await nextTick();
    expect(wrapper.find('.fake-split-view').attributes('data-right')).toBe('380');
    expect(wrapper.find('.fake-split-view').attributes('data-min-right')).toBe('100');
    expect(wrapper.find('.s-props-panel').exists()).toBe(true);
    wrapper.unmount();
  });

  test('hideSidebar 时不渲染 sidebar slot', () => {
    const wrapper = mount(Framework, {
      props: { disabledPageFragment: false, hideSidebar: true } as any,
      slots: { sidebar: '<i class="s-sidebar"></i>' },
    });
    expect(wrapper.find('.fake-split-view').attributes('data-left')).toBe('0');
    expect(wrapper.find('.fake-split-view').attributes('data-min-left')).toBe('0');
    expect(wrapper.find('.s-sidebar').exists()).toBe(false);
    wrapper.unmount();
  });

  test('属性面板浮动时不持久化右栏宽度', async () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return { left: 200, center: 600, right: 0 };
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      return null;
    });
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    await wrapper.find('.change-btn').trigger('click');
    expect(storageService.setItem).not.toHaveBeenCalledWith(expect.stringContaining('Right'), 200, expect.anything());
    wrapper.unmount();
  });

  test('PageBar 插槽透传', () => {
    const wrapper = mount(Framework, {
      props: { disabledPageFragment: false } as any,
      slots: {
        'page-bar-add-button': '<i class="s-add"></i>',
        'page-bar-title': '<i class="s-title"></i>',
        'page-bar-popover': '<i class="s-popover"></i>',
        'page-list-popover': '<i class="s-list"></i>',
      },
    });
    for (const c of ['.s-add', '.s-title', '.s-popover', '.s-list']) {
      expect(wrapper.find(c).exists()).toBe(true);
    }
  });

  test('卸载时断开 ResizeObserver', () => {
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    expect(() => wrapper.unmount()).not.toThrow();
  });
});
