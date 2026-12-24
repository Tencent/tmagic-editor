/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, inject, nextTick, reactive } from 'vue';
import { mount } from '@vue/test-utils';

import Framework from '@editor/layouts/Framework.vue';
import {
  DEFAULT_LEFT_COLUMN_WIDTH,
  DEFAULT_SPLIT_COLUMN_WIDTH,
  SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY,
} from '@editor/utils/const';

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
    props: ['left', 'right', 'minLeft', 'minRight', 'minCenter', 'width', 'splits', 'minSplit'],
    emits: ['change', 'update:splits', 'reset'],
    setup(p, { slots, expose, emit }) {
      const centerEl = { getBoundingClientRect: () => ({ left: 300, width: 400 }) };
      expose({ updateWidth: vi.fn(), centerEl });
      return () =>
        h(
          'div',
          {
            class: 'fake-split-view',
            'data-left': p.left,
            'data-right': p.right,
            'data-min-left': p.minLeft,
            'data-min-right': p.minRight,
            'data-min-split': p.minSplit,
            'data-splits': JSON.stringify(p.splits ?? []),
          },
          [
            slots.left?.(),
            (p.splits ?? []).map((split: { key: string }) => slots.split?.({ columnKey: split.key })),
            slots.center?.(),
            slots.right?.(),
            h('button', {
              class: 'change-btn',
              onClick: () => emit('change', { left: 100, right: 200, center: 600 }),
            }),
            h('button', {
              class: 'update-splits-btn',
              onClick: () => emit('update:splits', [{ key: 'layer', width: 400 }]),
            }),
            h('button', {
              class: 'reset-left-btn',
              onClick: () => emit('reset', 'left'),
            }),
            h('button', {
              class: 'reset-split-btn',
              onClick: () => emit('reset', { splitKey: 'layer' }),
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
    this.cb([], this);
    void el;
  }
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = FakeResizeObserver;

// useElementRect 统一用 getBoundingClientRect 取视口坐标，这里给所有元素一个固定 rect
const fixedRect = { width: 1000, height: 800, left: 12, top: 34 };
vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(fixedRect as DOMRect);

beforeEach(() => {
  vi.clearAllMocks();
  uiService.set.mockImplementation(() => undefined);
  storageService.getItem.mockImplementation(() => 0);
  uiService.get.mockImplementation((k: string) => {
    if (k === 'columnWidth') return { left: 200, center: 600, right: 200 };
    if (k === 'showSrc') return false;
    if (k === 'frameworkRect') return { width: 1000, height: 800 };
    if (k === 'hideSlideBar') return false;
    if (k === 'hidePropsPanel') return false;
    if (k === 'minLeftColumnWidth') return 100;
    if (k === 'minCenterColumnWidth') return 300;
    if (k === 'minRightColumnWidth') return 100;
    if (k === 'sideBarSplitColumns') return [];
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

  test('frameworkRect 使用视口坐标', async () => {
    mount(Framework, { props: { disabledPageFragment: false } as any });
    await nextTick();
    expect(uiService.set).toHaveBeenCalledWith('frameworkRect', {
      width: 1000,
      height: 800,
      left: 12,
      top: 34,
    });
  });

  test('实测画布列位置写入 centerColumnRect', async () => {
    mount(Framework, { props: { disabledPageFragment: false } as any });
    await nextTick();
    expect(uiService.set).toHaveBeenCalledWith('centerColumnRect', { left: 300, width: 400 });
  });

  test('列宽变化后重新实测画布列位置', async () => {
    const uiState = reactive({
      columnWidth: { left: 200, center: 600, right: 200 },
      sideBarSplitColumns: [] as any[],
    });
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return uiState.columnWidth;
      if (k === 'sideBarSplitColumns') return uiState.sideBarSplitColumns;
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'minLeftColumnWidth') return 100;
      if (k === 'minCenterColumnWidth') return 300;
      if (k === 'minRightColumnWidth') return 100;
      return null;
    });

    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    const before = uiService.set.mock.calls.filter(([key]) => key === 'centerColumnRect').length;

    uiState.columnWidth = { left: 100, center: 700, right: 200 };
    await nextTick();
    await nextTick();

    const after = uiService.set.mock.calls.filter(([key]) => key === 'centerColumnRect').length;
    expect(after).toBeGreaterThan(before);
    wrapper.unmount();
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
      if (k === 'sideBarSplitColumns') return [];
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

    // 隐藏期间尺寸不归零，拖拽其它列不会把左栏宽度写坏
    await wrapper.find('.change-btn').trigger('click');
    expect(storageService.setItem).not.toHaveBeenCalledWith(expect.stringContaining('Left'), 100, expect.anything());
    expect(uiState.columnWidth.left).toBe(200);

    uiState.hideSlideBar = false;
    await nextTick();
    expect(wrapper.find('.fake-split-view').attributes('data-left')).toBe('200');
    expect(wrapper.find('.fake-split-view').attributes('data-min-left')).toBe('100');
    expect(wrapper.find('.s-sidebar').exists()).toBe(true);
    wrapper.unmount();
  });

  test('属性面板浮动后隐藏右栏但保留属性面板浮动窗口，恢复时还原宽度', async () => {
    const uiState = reactive({
      hidePropsPanel: false,
      columnWidth: { left: 200, center: 600, right: 200 },
    });
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return uiState.columnWidth;
      if (k === 'hidePropsPanel') return uiState.hidePropsPanel;
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'minLeftColumnWidth') return 100;
      if (k === 'minCenterColumnWidth') return 300;
      if (k === 'minRightColumnWidth') return 100;
      if (k === 'sideBarSplitColumns') return [];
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

    uiState.hidePropsPanel = true;
    await nextTick();
    const hiddenAttrs = wrapper.find('.fake-split-view').attributes();
    expect(hiddenAttrs['data-right']).toBe('0');
    expect(hiddenAttrs['data-min-right']).toBe('0');
    expect(wrapper.find('.s-props-panel').exists()).toBe(true);

    await wrapper.find('.change-btn').trigger('click');
    expect(storageService.setItem).not.toHaveBeenCalledWith(expect.stringContaining('Right'), 200, expect.anything());
    expect(uiState.columnWidth.right).toBe(200);

    uiState.hidePropsPanel = false;
    await nextTick();
    expect(wrapper.find('.fake-split-view').attributes('data-right')).toBe('200');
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
      if (k === 'columnWidth') return { left: 200, center: 600, right: 200 };
      if (k === 'hidePropsPanel') return true;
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

  test('拆分列渲染容器并把元素登记到 provide 的注册表', async () => {
    const injected: any[] = [];
    const splitElsProbe = defineComponent({
      name: 'SplitElsProbe',
      setup() {
        injected.push(inject('sideBarSplitEls', null));
        return () => h('i', { class: 's-probe' });
      },
    });

    const uiState = reactive({ sideBarSplitColumns: [{ key: 'layer', width: 300 }] as any[] });
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return { left: 200, center: 600, right: 200 };
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'minLeftColumnWidth') return 100;
      if (k === 'minCenterColumnWidth') return 300;
      if (k === 'minRightColumnWidth') return 100;
      if (k === 'sideBarSplitColumns') return uiState.sideBarSplitColumns;
      return null;
    });

    const wrapper = mount(Framework, {
      props: { disabledPageFragment: false } as any,
      slots: { sidebar: splitElsProbe },
    });
    await nextTick();

    expect(wrapper.find('.fake-split-view').attributes('data-splits')).toBe(
      JSON.stringify([{ key: 'layer', width: 300 }]),
    );
    expect(wrapper.find('.fake-split-view').attributes('data-min-split')).toBe('240');
    expect(wrapper.find('.m-editor-framework-split').exists()).toBe(true);
    expect(injected[0]?.layer).toBe(wrapper.find('.m-editor-framework-split').element);

    uiState.sideBarSplitColumns = [];
    await nextTick();
    expect(wrapper.find('.m-editor-framework-split').exists()).toBe(false);
    expect(injected[0]?.layer).toBeUndefined();

    wrapper.unmount();
  });

  test('hideSidebar 时不渲染拆分列', () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return { left: 200, center: 600, right: 200 };
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'sideBarSplitColumns') return [{ key: 'layer', width: 300 }];
      return null;
    });

    const wrapper = mount(Framework, {
      props: { disabledPageFragment: false, hideSidebar: true } as any,
    });

    expect(wrapper.find('.fake-split-view').attributes('data-splits')).toBe('[]');
    expect(wrapper.find('.m-editor-framework-split').exists()).toBe(false);
    wrapper.unmount();
  });

  test('拖拽拆分列后写回 uiService 与 storage', async () => {
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    await wrapper.find('.update-splits-btn').trigger('click');

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', [{ key: 'layer', width: 400 }]);
    expect(storageService.setItem).toHaveBeenCalledWith(
      SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY,
      [{ key: 'layer', width: 400 }],
      { protocol: 'json' },
    );
    wrapper.unmount();
  });

  test('双击分隔条把左栏与拆分列恢复成默认宽度', async () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return { left: 200, center: 600, right: 200 };
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'sideBarSplitColumns') return [{ key: 'layer', width: 500 }];
      return null;
    });

    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });

    await wrapper.find('.reset-left-btn').trigger('click');
    expect(uiService.set).toHaveBeenCalledWith('columnWidth', {
      left: DEFAULT_LEFT_COLUMN_WIDTH,
      center: 600,
      right: 200,
    });

    await wrapper.find('.reset-split-btn').trigger('click');
    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', [
      { key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH },
    ]);

    wrapper.unmount();
  });

  test('根节点设置最小宽高与容器尺寸变量', () => {
    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    const style = wrapper.find('.m-editor').attributes('style');

    // 三列最小宽度之和，窗口更小时出滚动条而不是压缩布局
    expect(style).toContain('min-width: 500px');
    expect(style).toContain('min-height: 600px');
    // 停靠态浮窗按编辑器容器取上限
    expect(style).toContain('--editor-framework-width: 1000px');
    expect(style).toContain('--editor-framework-height: 800px');

    wrapper.unmount();
  });

  test('根节点最小宽度扣除隐藏列，与 SplitView 保持一致', async () => {
    const uiState = reactive({ hideSlideBar: false, hidePropsPanel: false });
    uiService.get.mockImplementation((k: string) => {
      if (k === 'columnWidth') return { left: 200, center: 600, right: 200 };
      if (k === 'showSrc') return false;
      if (k === 'frameworkRect') return { width: 1000, height: 800 };
      if (k === 'hideSlideBar') return uiState.hideSlideBar;
      if (k === 'hidePropsPanel') return uiState.hidePropsPanel;
      if (k === 'minLeftColumnWidth') return 100;
      if (k === 'minCenterColumnWidth') return 300;
      if (k === 'minRightColumnWidth') return 100;
      if (k === 'sideBarSplitColumns') return [];
      return null;
    });

    const wrapper = mount(Framework, { props: { disabledPageFragment: false } as any });
    expect(wrapper.find('.m-editor').attributes('style')).toContain('min-width: 500px');

    uiState.hideSlideBar = true;
    await nextTick();
    expect(wrapper.find('.m-editor').attributes('style')).toContain('min-width: 400px');

    uiState.hidePropsPanel = true;
    await nextTick();
    expect(wrapper.find('.m-editor').attributes('style')).toContain('min-width: 300px');

    wrapper.unmount();
  });
});
