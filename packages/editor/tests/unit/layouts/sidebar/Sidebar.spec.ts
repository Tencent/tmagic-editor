/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, reactive, ref } from 'vue';
import { mount } from '@vue/test-utils';

import Sidebar from '@editor/layouts/sidebar/Sidebar.vue';
import { DEFAULT_SPLIT_COLUMN_WIDTH, SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY } from '@editor/utils/const';

const depService = {
  get: vi.fn((name: string) => {
    if (name === 'collecting') return false;
    if (name === 'taskLength') return 0;
    return false;
  }),
};
const uiState: Record<string, any> = reactive({});
const uiService = {
  get: vi.fn((name: string) => {
    if (name === 'sideBarActiveTabName') return uiState.sideBarActiveTabName;
    if (name === 'sideBarSplitColumns') return uiState.sideBarSplitColumns ?? [];
    return { left: 200 };
  }),
  set: vi.fn((name: string, value: any) => {
    uiState[name] = value;
  }),
};
const storageService = {
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
};
const propsService = {
  getDisabledDataSource: vi.fn(() => false),
  getDisabledCodeBlock: vi.fn(() => false),
};

vi.mock('@editor/hooks/use-services', () => ({
  useServices: () => ({ depService, uiService, propsService, storageService }),
}));

vi.mock('@editor/hooks/use-editor-content-height', async () => {
  const { ref } = await import('vue');
  return { useEditorContentHeight: () => ({ height: ref(600) }) };
});

const dragstartHandler = vi.fn();
const dragendHandler = vi.fn();
const moveStartHandler = vi.fn();
const moveEndHandler = vi.fn();
const openFloatBox = vi.fn();
const floatBoxStates = reactive<
  Record<string, { status: boolean; top: number; left: number; width: number; height: number }>
>({});
vi.mock('@editor/hooks/use-float-box', () => ({
  useFloatBox: (slideKeys: any, getDefaultSize?: () => any) => {
    // 与真实 hook 的 immediate watch 一致：首帧就为每个 key 备好状态
    slideKeys.value.forEach((key: string) => {
      getDefaultSize?.();
      if (!floatBoxStates[key]) floatBoxStates[key] = { status: false, top: 0, left: 0, width: 0, height: 0 };
    });
    return {
      dragstartHandler,
      dragendHandler,
      moveStartHandler,
      moveEndHandler,
      openFloatBox,
      floatBoxStates: ref(floatBoxStates),
      showingBoxKeys: computed(() => Object.keys(floatBoxStates).filter((key) => floatBoxStates[key].status)),
    };
  },
}));

const contentMenuShow = vi.fn();
vi.mock('@editor/components/ContentMenu.vue', () => ({
  default: defineComponent({
    name: 'ContentMenu',
    props: ['menuData'],
    setup(p, { expose }) {
      expose({ show: contentMenuShow });
      return () =>
        h(
          'div',
          { class: 'content-menu' },
          (p.menuData || []).map((item: any, index: number) =>
            h(
              'button',
              {
                class: `menu-item-${index}`,
                key: index,
                'data-disabled': String(!!item.disabled),
                // 与 ToolButton 一致：置灰项点击不触发 handler
                onClick: () => {
                  if (!item.disabled) item.handler?.();
                },
              },
              item.text,
            ),
          ),
        );
    },
  }),
}));

vi.mock('@editor/layouts/sidebar/code-block/CodeBlockListPanel.vue', () => ({
  default: { name: 'CodeBlockListPanel', render: () => null },
}));
vi.mock('@editor/layouts/sidebar/data-source/DataSourceListPanel.vue', () => ({
  default: { name: 'DataSourceListPanel', render: () => null },
}));
vi.mock('@editor/layouts/sidebar/layer/LayerPanel.vue', () => ({
  default: defineComponent({
    name: 'LayerPanel',
    emits: ['node-dblclick'],
    setup(_, { emit }) {
      return () => h('button', { class: 'layer-node-emit', onClick: () => emit('node-dblclick', {}, {}) });
    },
  }),
}));
vi.mock('@editor/layouts/sidebar/ComponentListPanel.vue', () => ({
  default: { name: 'ComponentListPanel', render: () => null },
}));

const stub = (name: string) =>
  defineComponent({
    name,
    setup() {
      return () => h('div', { class: name });
    },
  });

vi.mock('@editor/components/Icon.vue', () => ({
  default: defineComponent({
    name: 'MIcon',
    props: ['icon'],
    setup: () => () => h('i', { class: 'fake-icon' }),
  }),
}));

vi.mock('@editor/components/FloatingBox.vue', () => ({
  default: defineComponent({
    name: 'FloatingBox',
    props: ['visible', 'width', 'height', 'title', 'position'],
    emits: ['update:visible', 'update:width', 'update:height', 'update:position', 'move-start', 'move-end'],
    setup(p, { slots, emit }) {
      return () =>
        h(
          'div',
          {
            class: 'floating-box',
            'data-width': p.width,
            'data-height': p.height,
            'data-left': p.position?.left,
            'data-top': p.position?.top,
          },
          [
            h('button', {
              class: 'float-geometry-btn',
              onClick: () => {
                emit('update:width', 420);
                emit('update:height', 520);
                emit('update:position', { left: 111, top: 222 });
              },
            }),
            h('button', {
              class: 'float-visible-btn',
              onClick: () => emit('update:visible', true),
            }),
            h('button', {
              class: 'float-move-btn',
              onClick: () => {
                emit('move-start');
                emit('move-end');
              },
            }),
            slots.body?.(),
          ],
        );
    },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  propsService.getDisabledDataSource.mockReturnValue(false);
  propsService.getDisabledCodeBlock.mockReturnValue(false);
  Object.keys(uiState).forEach((key) => delete uiState[key]);
  Object.keys(floatBoxStates).forEach((key) => delete floatBoxStates[key]);
  ['component-list', 'layer', 'code-block', 'data-source'].forEach((key) => {
    floatBoxStates[key] = { status: false, top: 0, left: 0, width: 0, height: 0 };
  });
  uiService.get.mockImplementation((name: string) => {
    if (name === 'sideBarActiveTabName') return uiState.sideBarActiveTabName;
    if (name === 'sideBarSplitColumns') return uiState.sideBarSplitColumns ?? [];
    // 拆分列总宽上限依赖这些字段，容器足够宽时拆分不受限
    if (name === 'frameworkRect') return { width: uiState.frameworkWidth ?? 4000 };
    if (name === 'minLeftColumnWidth') return 345;
    if (name === 'minCenterColumnWidth') return 400;
    if (name === 'minRightColumnWidth') return 300;
    if (name === 'hideSlideBar' || name === 'hidePropsPanel') return false;
    return { left: 200 };
  });
});

const baseProps = (extra: any = {}) => ({
  data: {
    type: 'tabs',
    status: '组件',
    items: ['component-list', 'layer', 'code-block', 'data-source'],
  },
  layerContentMenu: [],
  customContentMenu: (m: any) => m,
  ...extra,
});

describe('Sidebar', () => {
  test('渲染 4 个 sidebar header 条目', () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    expect(wrapper.findAll('.m-editor-sidebar-header-item').length).toBe(4);
    wrapper.unmount();
  });

  test('disabledDataSource 时不展示 data-source', () => {
    propsService.getDisabledDataSource.mockReturnValue(true);
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    expect(wrapper.findAll('.m-editor-sidebar-header-item').length).toBe(3);
    wrapper.unmount();
  });

  test('disabledCodeBlock 时不展示 code-block', () => {
    propsService.getDisabledCodeBlock.mockReturnValue(true);
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    expect(wrapper.findAll('.m-editor-sidebar-header-item').length).toBe(3);
    wrapper.unmount();
  });

  test('点击 header item 切换 activeTabName', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    const items = wrapper.findAll('.m-editor-sidebar-header-item');
    await items[1].trigger('click');
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');
    wrapper.unmount();
  });

  test('items 为空时不渲染 sidebar', () => {
    const wrapper = mount(Sidebar, {
      props: baseProps({ data: { type: 'tabs', status: '', items: [] } }) as any,
    });
    expect(wrapper.find('.m-editor-sidebar').exists()).toBe(false);
    wrapper.unmount();
  });

  test('sideBarItems 写入 uiService', () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    expect(uiService.set).toHaveBeenCalledWith('sideBarItems', expect.any(Array));
    wrapper.unmount();
  });

  test('data.status 变化时同步 activeTabName', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    await wrapper.setProps({ data: { type: 'tabs', status: '数据源', items: ['data-source'] } });
    await nextTick();
    expect((wrapper.vm as any).activeTabName).toBe('数据源');
    wrapper.unmount();
  });

  test('beforeClick 返回 false 时不切换', async () => {
    const beforeClick = vi.fn(async () => false);
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: 'A',
          items: [
            { $key: 'a', text: 'A', component: stub('A'), beforeClick },
            { $key: 'b', text: 'B', component: stub('B') },
          ],
        },
      }) as any,
    });
    const items = wrapper.findAll('.m-editor-sidebar-header-item');
    await items[0].trigger('click');
    await nextTick();
    expect(beforeClick).toHaveBeenCalled();
    wrapper.unmount();
  });

  test('dragstartHandler 触发', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    const items = wrapper.findAll('.m-editor-sidebar-header-item');
    await items[0].trigger('dragstart');
    expect(dragstartHandler).toHaveBeenCalled();
    wrapper.unmount();
  });

  test('dragendHandler 触发', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    const items = wrapper.findAll('.m-editor-sidebar-header-item');
    await items[0].trigger('dragend');
    expect(dragendHandler).toHaveBeenCalled();
    wrapper.unmount();
  });

  test('拖出与收回浮动面板时内容 DOM 节点保持不变', async () => {
    let setupCount = 0;
    const floatPanel = defineComponent({
      name: 'FloatPanel',
      setup() {
        setupCount += 1;
        return () => h('div', { class: 'float-panel' }, `setup:${setupCount}`);
      },
    });

    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: 'FP',
          items: [{ $key: 'fp', text: 'FP', component: floatPanel }],
        },
      }) as any,
      attachTo: document.body,
    });
    await nextTick();

    // 节点不移动，内部 iframe 才不会被浏览器重新加载
    const panelEl = document.querySelector('.float-panel');
    expect(panelEl).not.toBeNull();
    expect(setupCount).toBe(1);

    floatBoxStates.fp = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();

    expect(document.querySelector('.float-panel')).toBe(panelEl);
    expect(setupCount).toBe(1);

    floatBoxStates.fp.status = false;
    await nextTick();
    await nextTick();

    expect(document.querySelector('.float-panel')).toBe(panelEl);
    expect(setupCount).toBe(1);

    wrapper.unmount();
  });

  test('反复切换浮动状态不会重建内容节点', async () => {
    const floatPanel = defineComponent({
      name: 'FloatPanel',
      setup: () => () => h('div', { class: 'float-panel' }),
    });
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: 'FP',
          items: [{ $key: 'fp', text: 'FP', component: floatPanel }],
        },
      }) as any,
      attachTo: document.body,
    });
    await nextTick();

    const panelEl = document.querySelector('.float-panel');
    expect(panelEl).not.toBeNull();

    for (const status of [true, false, true]) {
      floatBoxStates.fp.status = status;
      await nextTick();
      await nextTick();
      expect(document.querySelector('.float-panel')).toBe(panelEl);
    }

    wrapper.unmount();
  });

  test('浮动面板拖拽缩放后把几何写回状态', async () => {
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: 'FP',
          items: [{ $key: 'fp', text: 'FP', component: stub('FloatPanel') }],
        },
      }) as any,
      attachTo: document.body,
    });
    await nextTick();

    floatBoxStates.fp = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();

    (document.querySelector('.float-geometry-btn') as HTMLButtonElement).click();
    await nextTick();
    expect(floatBoxStates.fp.width).toBe(420);
    expect(floatBoxStates.fp.height).toBe(520);
    expect(floatBoxStates.fp.left).toBe(111);
    expect(floatBoxStates.fp.top).toBe(222);

    wrapper.unmount();
  });

  test('浮动面板宽度跟随左栏宽度', async () => {
    const columnWidth = reactive({ left: 200 });
    uiService.get.mockImplementation((name: string) => {
      if (name === 'sideBarActiveTabName') return uiState.sideBarActiveTabName;
      if (name === 'sideBarSplitColumns') return uiState.sideBarSplitColumns ?? [];
      return columnWidth;
    });
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();
    expect(document.querySelector('.floating-box')?.getAttribute('data-width')).toBe('200');

    // 左栏宽度不再因隐藏归零，浮窗宽度直接跟随当前左栏宽度
    columnWidth.left = 260;
    await nextTick();
    expect(document.querySelector('.floating-box')).not.toBeNull();
    expect(document.querySelector('.floating-box')?.getAttribute('data-width')).toBe('260');

    wrapper.unmount();
  });

  test('浮动面板数量变化时会切换 activeTabName', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');
    expect(uiService.set).toHaveBeenCalledWith('hideSlideBar', false);
    expect(uiState.sideBarFloatBoxKeys).toEqual(['component-list']);

    ['layer', 'code-block', 'data-source'].forEach((key) => {
      floatBoxStates[key] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    });
    await nextTick();
    expect((wrapper.vm as any).activeTabName).toBe('');
    expect(uiService.set).toHaveBeenCalledWith('hideSlideBar', true);

    wrapper.unmount();
  });

  test('关闭浮动面板后选中回到侧栏的对应项', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    floatBoxStates.layer = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    expect((wrapper.vm as any).activeTabName).toBe('组件');

    floatBoxStates.layer.status = false;
    await nextTick();
    await nextTick();
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');
    expect(wrapper.findAll('.m-editor-sidebar-header-item')[1].classes()).toContain('is-active');

    wrapper.unmount();
  });

  test('activeTabName 不对应任何 tab 时，所有 tab 拖出仍隐藏左侧栏', async () => {
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: { type: 'tabs', status: '0', items: ['component-list', 'layer'] },
      }) as any,
      attachTo: document.body,
    });
    await nextTick();

    ['component-list', 'layer'].forEach((key) => {
      floatBoxStates[key] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    });
    await nextTick();

    expect((wrapper.vm as any).activeTabName).toBe('');
    expect(uiService.set).toHaveBeenCalledWith('hideSlideBar', true);
    wrapper.unmount();
  });

  test('自定义 sidebar item 可渲染 slots 组件', async () => {
    const customPanel = stub('CustomPanel');
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: '自定义',
          items: [
            {
              $key: 'custom',
              text: '自定义',
              component: customPanel,
              slots: { componentList: stub('SlotComponentList') },
            },
          ],
        },
      }) as any,
    });
    await wrapper.find('.m-editor-sidebar-header-item').trigger('click');
    expect(wrapper.find('.CustomPanel').exists()).toBe(true);
    wrapper.unmount();
  });

  test('dep collecting 时展示 tips 区域', async () => {
    depService.get.mockImplementation((name: string) => {
      if (name === 'collecting') return true;
      if (name === 'taskLength') return 3;
      return false;
    });
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    expect(wrapper.find('.m-editor-sidebar-tips').exists()).toBe(true);
    expect(wrapper.find('.m-editor-sidebar-tips').text()).toContain('剩余任务：3');
    await wrapper.find('.close-icon').trigger('click');
    expect(wrapper.find('.m-editor-sidebar-tips').exists()).toBe(false);
    wrapper.unmount();
  });

  test('右键菜单包含浮动弹窗与向右拆分，浮动弹窗与拖出共用开窗逻辑', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    await wrapper.findAll('.m-editor-sidebar-header-item')[1].trigger('contextmenu', { clientX: 120 });
    expect(contentMenuShow).toHaveBeenCalled();

    const menuItems = document.querySelectorAll('.content-menu .menu-item-0, .content-menu .menu-item-1');
    expect(Array.from(menuItems).map((item) => item.textContent)).toEqual(['浮动弹窗', '向右拆分']);

    (document.querySelector('.content-menu .menu-item-0') as HTMLButtonElement).click();
    expect(openFloatBox).toHaveBeenCalledWith('layer', 120);

    wrapper.unmount();
  });

  test('向右拆分后写入拆分列并持久化，header item 隐藏且展示拆分标题栏', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    await wrapper.findAll('.m-editor-sidebar-header-item')[1].trigger('contextmenu', { clientX: 10 });
    (document.querySelector('.content-menu .menu-item-1') as HTMLButtonElement).click();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', [
      { key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH },
    ]);
    expect(storageService.setItem).toHaveBeenCalledWith(
      SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY,
      [{ key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH }],
      { protocol: 'json' },
    );

    expect(wrapper.findAll('.m-editor-sidebar-header-item')[1].attributes('style')).toContain('display: none');
    expect(wrapper.find('.m-editor-sidebar-split-title').text()).toContain('已选组件');

    wrapper.unmount();
  });

  test('tab 只剩一项且没有拆分列时，向右拆分置灰', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    // 其余三块都浮动，tab 里只剩 data-source，且没有任何拆分列可退回
    ['component-list', 'layer', 'code-block'].forEach((key) => {
      floatBoxStates[key] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    });
    await nextTick();
    await nextTick();

    await wrapper.findAll('.m-editor-sidebar-header-item')[3].trigger('contextmenu', { clientX: 10 });
    await nextTick();

    expect(document.querySelector('.content-menu .menu-item-1')?.getAttribute('data-disabled')).toBe('true');
    // 浮动弹窗不受影响
    expect(document.querySelector('.content-menu .menu-item-0')?.getAttribute('data-disabled')).toBe('false');

    wrapper.unmount();
  });

  test('tab 只剩一项但有拆分列可退回时，向右拆分不置灰', async () => {
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    // tab 里只剩 data-source，但已有拆分列可以退回，拆分仍然有效
    ['component-list', 'code-block'].forEach((key) => {
      floatBoxStates[key] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    });
    await nextTick();
    await nextTick();

    await wrapper.findAll('.m-editor-sidebar-header-item')[3].trigger('contextmenu', { clientX: 10 });
    await nextTick();

    expect(document.querySelector('.content-menu .menu-item-1')?.getAttribute('data-disabled')).toBe('false');

    wrapper.unmount();
  });

  test('tab 还有多项时，向右拆分不置灰', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    await wrapper.findAll('.m-editor-sidebar-header-item')[1].trigger('contextmenu', { clientX: 10 });
    await nextTick();

    expect(document.querySelector('.content-menu .menu-item-1')?.getAttribute('data-disabled')).toBe('false');

    wrapper.unmount();
  });

  test('剩余空间不足一列最小宽度时，向右拆分置灰', async () => {
    // 上限 = 1045 - 345 - 400 - 300 = 0，容器刚好只够三列最小宽度
    uiState.frameworkWidth = 1045;
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    await wrapper.findAll('.m-editor-sidebar-header-item')[1].trigger('contextmenu', { clientX: 10 });
    await nextTick();

    expect(document.querySelector('.content-menu .menu-item-1')?.getAttribute('data-disabled')).toBe('true');

    wrapper.unmount();
  });

  test('关闭拆分列后还原侧栏并选中对应项', async () => {
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    expect(wrapper.find('.m-editor-sidebar-split-title').exists()).toBe(true);

    await wrapper.find('.m-editor-sidebar-split-title .close-icon').trigger('click');
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', []);
    expect(wrapper.find('.m-editor-sidebar-split-title').exists()).toBe(false);
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');

    wrapper.unmount();
  });

  test('拆分列内容渲染到 Framework 提供的容器中', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const splitEls = reactive<Record<string, HTMLElement>>({ layer: container });

    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];
    const wrapper = mount(Sidebar, {
      props: baseProps() as any,
      attachTo: document.body,
      global: { provide: { sideBarSplitEls: splitEls } },
    });
    await nextTick();

    expect(container.querySelector('.m-editor-sidebar-content-split')).not.toBeNull();
    expect(wrapper.find('.m-editor-sidebar-content-split').exists()).toBe(false);

    wrapper.unmount();
    container.remove();
  });

  test('浮动让最后一块面板离开侧栏时，最近拆分的列退回 tab', async () => {
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];
    const wrapper = mount(Sidebar, {
      props: baseProps({ data: { type: 'tabs', status: '组件', items: ['component-list', 'layer'] } }) as any,
      attachTo: document.body,
    });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();

    // 最近拆分的 layer 退回 tab，左栏保留而不是被隐藏
    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', []);
    expect(uiService.set).not.toHaveBeenCalledWith('hideSlideBar', true);
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');
    expect(wrapper.find('.m-editor-sidebar-split-title').exists()).toBe(false);

    wrapper.unmount();
  });

  test('多个拆分列时只退回最近拆分的那一列', async () => {
    uiState.sideBarSplitColumns = [
      { key: 'layer', width: 300 },
      { key: 'code-block', width: 320 },
    ];
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: { type: 'tabs', status: '组件', items: ['component-list', 'layer', 'code-block'] },
      }) as any,
      attachTo: document.body,
    });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', [{ key: 'layer', width: 300 }]);
    expect(uiService.set).not.toHaveBeenCalledWith('hideSlideBar', true);
    expect((wrapper.vm as any).activeTabName).toBe('代码编辑');

    wrapper.unmount();
  });

  test('拆分导致所有面板都离开侧栏时退回新拆分列前面最近的一列', async () => {
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];
    const wrapper = mount(Sidebar, {
      props: baseProps({ data: { type: 'tabs', status: '组件', items: ['component-list', 'layer'] } }) as any,
      attachTo: document.body,
    });
    await nextTick();

    // 再拆分最后一块面板：保留刚拆出的 component-list，把前面的 layer 退回 tab
    uiState.sideBarSplitColumns = [
      { key: 'layer', width: 300 },
      { key: 'component-list', width: 300 },
    ];
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', [{ key: 'component-list', width: 300 }]);
    expect(uiService.set).not.toHaveBeenCalledWith('hideSlideBar', true);
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');

    wrapper.unmount();
  });

  test('拆分最后一个 tab 时退回原有拆分中最近的一列', async () => {
    // 已有两个拆分列 + 一个浮窗，tab 里只剩 data-source
    uiState.sideBarSplitColumns = [
      { key: 'layer', width: 300 },
      { key: 'code-block', width: 320 },
    ];
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();

    // 拆分 tab 里最后剩下的 data-source：保留它，退回离它最近的 code-block
    uiState.sideBarSplitColumns = [
      { key: 'layer', width: 300 },
      { key: 'code-block', width: 320 },
      { key: 'data-source', width: 345 },
    ];
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', [
      { key: 'layer', width: 300 },
      { key: 'data-source', width: 345 },
    ]);
    expect(uiService.set).not.toHaveBeenCalledWith('hideSlideBar', true);
    expect((wrapper.vm as any).activeTabName).toBe('代码编辑');

    wrapper.unmount();
  });

  test('拆分前没有任何拆分列时，把刚拆出的那一列退回 tab', async () => {
    const wrapper = mount(Sidebar, {
      props: baseProps({ data: { type: 'tabs', status: '组件', items: ['component-list', 'layer'] } }) as any,
      attachTo: document.body,
    });
    await nextTick();

    // 浮动一块后拆分剩下的那块：tab 里只剩 layer，拆走后必须退回 tab 而不是隐藏左栏
    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();

    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', []);
    expect(uiService.set).not.toHaveBeenCalledWith('hideSlideBar', true);
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');

    wrapper.unmount();
  });

  test('tab 只剩一项时拆分，该项退回 tab 而不是全部离开侧栏', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    // 其余三块都浮动，tab 里只剩 data-source
    ['component-list', 'layer', 'code-block'].forEach((key) => {
      floatBoxStates[key] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    });
    await nextTick();
    await nextTick();

    // 拆分 tab 里最后剩下的 data-source：拆分前没有任何拆分列，只能把它自己退回 tab
    uiState.sideBarSplitColumns = [{ key: 'data-source', width: 345 }];
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', []);
    expect(uiService.set).not.toHaveBeenCalledWith('hideSlideBar', true);
    expect((wrapper.vm as any).activeTabName).toBe('数据源');

    wrapper.unmount();
  });

  test('所有面板都浮动时不渲染空的侧栏 header', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    expect(wrapper.find('.m-editor-sidebar-header').isVisible()).toBe(true);

    ['component-list', 'layer', 'code-block', 'data-source'].forEach((key) => {
      floatBoxStates[key] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    });
    await nextTick();
    await nextTick();

    // header 宽度写死 40px，侧栏隐藏后父容器宽 0 且 overflow: visible，
    // 空的 header 会溢出成一条白底窄列盖住画布列
    expect(wrapper.find('.m-editor-sidebar-header').isVisible()).toBe(false);

    wrapper.unmount();
  });

  test('仍有面板留在侧栏时保留 header', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    floatBoxStates.layer = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();

    expect(wrapper.find('.m-editor-sidebar-header').isVisible()).toBe(true);

    wrapper.unmount();
  });

  test('storage 恢复的失效拆分列被剪除', async () => {
    uiState.sideBarSplitColumns = [{ key: 'not-exist', width: 300 }];
    const wrapper = mount(Sidebar, { props: baseProps() as any });
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', []);
    expect(wrapper.find('.m-editor-sidebar-split-title').exists()).toBe(false);

    wrapper.unmount();
  });

  test('自定义 sidebar item 的 layerNodeLabel slot 渲染对应组件', async () => {
    const slotHost = defineComponent({
      name: 'SlotHost',
      setup(_, { slots }) {
        return () => h('div', { class: 'slot-host' }, [slots['layer-node-label']?.({ data: {} })]);
      },
    });
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: '自定义',
          items: [
            {
              $key: 'custom',
              text: '自定义',
              component: slotHost,
              slots: { layerNodeLabel: stub('SlotLayerLabel'), layerNodeTool: stub('SlotLayerTool') },
            },
          ],
        },
      }) as any,
    });

    expect(wrapper.find('.SlotLayerLabel').exists()).toBe(true);
    expect(wrapper.find('.SlotLayerTool').exists()).toBe(false);

    wrapper.unmount();
  });

  test('自定义 sidebar item 的 dataSourcePanelTool slot 渲染对应组件', async () => {
    const slotHost = defineComponent({
      name: 'SlotHost',
      setup(_, { slots }) {
        return () => h('div', { class: 'slot-host' }, [slots['data-source-panel-tool']?.({ data: {} })]);
      },
    });
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: '自定义',
          items: [
            {
              $key: 'custom',
              text: '自定义',
              component: slotHost,
              slots: { dataSourcePanelTool: stub('SlotDataSourceTool') },
            },
          ],
        },
      }) as any,
    });

    expect(wrapper.find('.SlotDataSourceTool').exists()).toBe(true);

    wrapper.unmount();
  });

  test('FloatingBox 的 visible 与移动事件透传', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    (document.querySelector('.float-visible-btn') as HTMLButtonElement).click();
    await nextTick();
    expect(floatBoxStates['component-list'].status).toBe(true);

    (document.querySelector('.float-move-btn') as HTMLButtonElement).click();
    expect(moveStartHandler).toHaveBeenCalled();
    expect(moveEndHandler).toHaveBeenCalled();

    wrapper.unmount();
  });

  test('LayerPanel 的 node-dblclick 透传为组件事件', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any });

    await wrapper.find('.layer-node-emit').trigger('click');
    expect(wrapper.emitted('layer-node-dblclick')).toBeTruthy();

    wrapper.unmount();
  });

  test('自定义 sidebar item 可渲染全部 slots 组件', async () => {
    const slotNames = [
      'component-list',
      'component-list-panel-header',
      'component-list-item',
      'layer-panel-header',
      'code-block-panel-header',
      'code-block-panel-tool',
      'code-block-panel-search',
      'layer-node-content',
      'layer-node-label',
      'layer-node-tool',
      'data-source-panel-tool',
      'data-source-panel-search',
    ];
    const slotHost = defineComponent({
      name: 'AllSlotsHost',
      setup(_, { slots }) {
        return () =>
          h(
            'div',
            { class: 'all-slots-host' },
            slotNames.map((name) =>
              slots[name]?.({
                id: 'id',
                data: {},
                nodeData: {},
                componentGroupList: [],
                component: {},
              }),
            ),
          );
      },
    });
    const configSlots = {
      componentList: stub('SlotComponentList'),
      componentListPanelHeader: stub('SlotComponentListHeader'),
      componentListItem: stub('SlotComponentListItem'),
      layerPanelHeader: stub('SlotLayerPanelHeader'),
      codeBlockPanelHeader: stub('SlotCodeBlockHeader'),
      codeBlockPanelTool: stub('SlotCodeBlockTool'),
      codeBlockPanelSearch: stub('SlotCodeBlockSearch'),
      layerNodeContent: stub('SlotLayerNodeContent'),
      layerNodeLabel: stub('SlotLayerNodeLabel'),
      layerNodeTool: stub('SlotLayerNodeTool'),
      dataSourcePanelTool: stub('SlotDataSourcePanelTool'),
      dataSourcePanelSearch: stub('SlotDataSourcePanelSearch'),
    };
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: '自定义',
          items: [{ $key: 'custom', text: '自定义', component: slotHost, slots: configSlots }],
        },
      }) as any,
    });

    Object.values(configSlots).forEach((slot) => {
      expect(wrapper.find(`.${slot.name}`).exists()).toBe(true);
    });

    wrapper.unmount();
  });

  test('Sidebar 自身声明的作用域 slot 透传给面板组件', async () => {
    const slotHost = defineComponent({
      name: 'SlotHost',
      setup(_, { slots }) {
        return () => h('div', { class: 'slot-host' }, [slots['layer-node-label']?.({ data: {} })]);
      },
    });
    const wrapper = mount(Sidebar, {
      props: baseProps({
        data: {
          type: 'tabs',
          status: 'A',
          items: [{ $key: 'layer', text: 'A', component: slotHost }],
        },
      }) as any,
      slots: {
        'layer-node-label': () => h('span', { class: 'forwarded-label' }, 'label'),
      },
    });

    expect(wrapper.find('.forwarded-label').exists()).toBe(true);

    wrapper.unmount();
  });
});
