/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, reactive, ref } from 'vue';
import { mount } from '@vue/test-utils';

import Sidebar from '@editor/layouts/sidebar/Sidebar.vue';

const depService = {
  get: vi.fn((name: string) => {
    if (name === 'collecting') return false;
    if (name === 'taskLength') return 0;
    return false;
  }),
};
const uiState: Record<string, any> = reactive({});
const uiService = {
  get: vi.fn((name: string) => (name === 'sideBarActiveTabName' ? uiState.sideBarActiveTabName : { left: 200 })),
  set: vi.fn((name: string, value: any) => {
    uiState[name] = value;
  }),
};
const propsService = {
  getDisabledDataSource: vi.fn(() => false),
  getDisabledCodeBlock: vi.fn(() => false),
};

vi.mock('@editor/hooks/use-services', () => ({
  useServices: () => ({ depService, uiService, propsService }),
}));

vi.mock('@editor/hooks/use-editor-content-height', () => ({
  useEditorContentHeight: () => ({ height: { value: 600 } }),
}));

const dragstartHandler = vi.fn();
const dragendHandler = vi.fn();
const floatBoxStates = reactive<
  Record<string, { status: boolean; top: number; left: number; width: number; height: number }>
>({});
vi.mock('@editor/hooks/use-float-box', () => ({
  useFloatBox: (slideKeys: any) => {
    // 与真实 hook 的 immediate watch 一致：首帧就为每个 key 备好状态
    slideKeys.value.forEach((key: string) => {
      if (!floatBoxStates[key]) floatBoxStates[key] = { status: false, top: 0, left: 0, width: 0, height: 0 };
    });
    return {
      dragstartHandler,
      dragendHandler,
      floatBoxStates: ref(floatBoxStates),
      showingBoxKeys: computed(() => Object.keys(floatBoxStates).filter((key) => floatBoxStates[key].status)),
    };
  },
}));

vi.mock('@editor/layouts/sidebar/code-block/CodeBlockListPanel.vue', () => ({
  default: { name: 'CodeBlockListPanel', render: () => null },
}));
vi.mock('@editor/layouts/sidebar/data-source/DataSourceListPanel.vue', () => ({
  default: { name: 'DataSourceListPanel', render: () => null },
}));
vi.mock('@editor/layouts/sidebar/layer/LayerPanel.vue', () => ({
  default: { name: 'LayerPanel', render: () => null },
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
    emits: ['update:visible', 'update:width', 'update:height', 'update:position'],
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
  uiService.get.mockImplementation((name: string) =>
    name === 'sideBarActiveTabName' ? uiState.sideBarActiveTabName : { left: 200 },
  );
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

  test('左栏隐藏时浮动面板保留收起前的宽度', async () => {
    const columnWidth = reactive({ left: 200 });
    uiService.get.mockImplementation((name: string) =>
      name === 'sideBarActiveTabName' ? uiState.sideBarActiveTabName : columnWidth,
    );
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    await nextTick();
    expect(document.querySelector('.floating-box')?.getAttribute('data-width')).toBe('200');

    columnWidth.left = 0;
    await nextTick();
    expect(document.querySelector('.floating-box')).not.toBeNull();
    expect(document.querySelector('.floating-box')?.getAttribute('data-width')).toBe('200');

    wrapper.unmount();
  });

  test('浮动面板数量变化时会切换 activeTabName', async () => {
    const wrapper = mount(Sidebar, { props: baseProps() as any, attachTo: document.body });
    await nextTick();

    floatBoxStates['component-list'] = { status: true, top: 0, left: 0, width: 0, height: 0 };
    await nextTick();
    expect((wrapper.vm as any).activeTabName).toBe('已选组件');
    expect(uiService.set).toHaveBeenCalledWith('hideSlideBar', false);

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
});
