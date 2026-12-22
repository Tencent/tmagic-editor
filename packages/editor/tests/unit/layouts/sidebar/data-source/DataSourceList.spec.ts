/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import { mount } from '@vue/test-utils';

import DataSourceList from '@editor/layouts/sidebar/data-source/DataSourceList.vue';

const editorService = {
  get: vi.fn(),
  select: vi.fn(),
};
const dataSourceService = {
  get: vi.fn(),
};
const depService = {
  getTargets: vi.fn(() => ({})),
};

const { handlers, nodeStatusMap } = vi.hoisted(() => {
  const handlers: Record<string, (e: KeyboardEvent) => void | Promise<void>> = {};
  const nodeStatusMap = { value: new Map<any, any>() };
  return { handlers, nodeStatusMap };
});

const keybindingService = {
  registerCommand: vi.fn((name: string, fn: any) => {
    handlers[name] = fn;
  }),
  unregisterCommand: vi.fn((name: string) => {
    delete handlers[name];
  }),
  register: vi.fn(),
  registerEl: vi.fn(),
  unregisterEl: vi.fn(),
};

vi.mock('@editor/hooks/use-services', () => ({
  useServices: () => ({ editorService, dataSourceService, depService, keybindingService }),
}));

vi.mock('@editor/hooks/use-node-status', () => ({
  useNodeStatus: () => ({ nodeStatusMap }),
}));

const keyEv = (extra: Partial<KeyboardEvent> = {}): KeyboardEvent => {
  const event: Partial<KeyboardEvent> = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...extra };
  return event as KeyboardEvent;
};

const mkStatus = (visible = true, expand = false, selected = false) => ({ visible, expand, selected, draggable: true });

vi.mock('@editor/hooks/use-filter', () => ({
  useFilter: (list: any, _nodeStatusMap: any, filterNode: any) => ({
    filterTextChangeHandler: (value: string) => list.value.forEach((item: any) => filterNode(value, item)),
  }),
}));

vi.mock('@editor/components/Tree.vue', () => ({
  default: defineComponent({
    name: 'TreeStub',
    props: ['data', 'nodeStatusMap', 'indent', 'nextLevelIndentIncrement'],
    emits: ['node-click', 'node-contextmenu'],
    setup(_p, { emit, slots }) {
      return () =>
        h('div', { class: 'fake-tree' }, [
          h('button', {
            class: 'click-btn',
            onClick: () => emit('node-click', new MouseEvent('click'), { type: 'node', key: 'cmp1' }),
          }),
          h('button', {
            class: 'menu-btn',
            onClick: () => emit('node-contextmenu', new MouseEvent('contextmenu'), { type: 'ds', id: 'd1' }),
          }),
          slots['tree-node-label']?.({ data: { type: 'ds', name: 'D1' } }),
          slots['tree-node-tool']?.({ data: { type: 'ds', name: 'D1', key: 'd1' } }),
        ]);
    },
  }),
}));

vi.mock('@editor/components/Icon.vue', () => ({
  default: defineComponent({
    name: 'EditorIcon',
    props: ['icon'],
    emits: ['click'],
    setup(_p, { emit }) {
      return () => h('i', { class: 'edit-icon', onClick: (e: Event) => emit('click', e) });
    },
  }),
}));

vi.mock('@tmagic/design', () => ({
  TMagicTooltip: defineComponent({
    name: 'TMagicTooltip',
    props: ['content', 'placement', 'effect'],
    setup(_p, { slots }) {
      return () => h('div', { class: 'fake-tooltip' }, slots.default?.());
    },
  }),
  TMagicPopconfirm: defineComponent({
    name: 'TMagicPopconfirm',
    props: ['title', 'placement', 'width'],
    emits: ['confirm', 'cancel'],
    setup(_p, { slots }) {
      return () => h('div', { class: 'fake-popconfirm' }, slots.reference?.());
    },
  }),
  TMagicButton: defineComponent({
    name: 'TMagicButton',
    props: ['icon', 'link'],
    setup(_p, { slots, attrs }) {
      return () => h('button', { ...attrs, class: 'edit-icon' }, slots.default?.());
    },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  Object.keys(handlers).forEach((name) => delete handlers[name]);
  nodeStatusMap.value = new Map();
  depService.getTargets.mockReturnValue({});
  dataSourceService.get.mockImplementation((k: string) => {
    if (k === 'editable') return true;
    if (k === 'dataSources') return [{ id: 'd1', title: 'D1', methods: [] }];
    return null;
  });
  editorService.get.mockImplementation((k: string) => {
    if (k === 'root') return { items: [{ id: 'p1', name: 'page1' }] };
    if (k === 'stage') return { select: vi.fn() };
    return null;
  });
});

describe('DataSourceList', () => {
  test('渲染 Tree 与节点工具', () => {
    const wrapper = mount(DataSourceList);
    expect(wrapper.findComponent({ name: 'TreeStub' }).exists()).toBe(true);
    expect(wrapper.findAll('.edit-icon').length).toBeGreaterThan(0);
  });

  test('点击 Tree 节点选中组件', async () => {
    const stageSelect = vi.fn();
    editorService.get.mockImplementation((k: string) => {
      if (k === 'root') return { items: [{ id: 'p1', name: 'page1' }] };
      if (k === 'stage') return { select: stageSelect };
      return null;
    });
    const wrapper = mount(DataSourceList);
    await wrapper.find('.click-btn').trigger('click');
    expect(editorService.select).toHaveBeenCalledWith('cmp1');
    expect(stageSelect).toHaveBeenCalledWith('cmp1');
  });

  test('右键 Tree 节点 emit node-contextmenu', async () => {
    const wrapper = mount(DataSourceList);
    await wrapper.find('.menu-btn').trigger('click');
    expect(wrapper.emitted('node-contextmenu')).toBeTruthy();
  });

  test('点击编辑图标 emit edit', async () => {
    const wrapper = mount(DataSourceList);
    const icons = wrapper.findAll('.edit-icon');
    await icons[0].trigger('click');
    expect(wrapper.emitted('edit')?.[0]?.[0]).toBe('d1');
  });

  test('删除图标由 Popconfirm 包裹，确认后才 emit remove', async () => {
    const wrapper = mount(DataSourceList);
    const popconfirm = wrapper.findComponent({ name: 'TMagicPopconfirm' });
    expect(popconfirm.exists()).toBe(true);
    expect(popconfirm.props('title')).toBe('确定删除?');
    expect(popconfirm.props('placement')).toBe('right');

    await wrapper.findAll('.edit-icon')[1].trigger('click');
    expect(wrapper.emitted('remove')).toBeFalsy();

    popconfirm.vm.$emit('confirm');
    expect(wrapper.emitted('remove')?.[0]?.[0]).toBe('d1');
  });

  test('editable=false 时不显示删除图标和 Popconfirm', () => {
    dataSourceService.get.mockImplementation((k: string) => {
      if (k === 'editable') return false;
      if (k === 'dataSources') return [{ id: 'd1', title: 'D1' }];
      return null;
    });
    const wrapper = mount(DataSourceList);
    expect(wrapper.findAll('.edit-icon').length).toBe(1);
    expect(wrapper.findComponent({ name: 'TMagicPopconfirm' }).exists()).toBe(false);
  });

  test('list 计算: dataSources 为空时为空数组', () => {
    dataSourceService.get.mockImplementation((k: string) => {
      if (k === 'editable') return true;
      if (k === 'dataSources') return [];
      return null;
    });
    const wrapper = mount(DataSourceList);
    expect(wrapper.findComponent({ name: 'TreeStub' }).props('data').length).toBe(0);
  });

  test('list 计算: 合并依赖节点并按页面分类', () => {
    depService.getTargets.mockReturnValue({
      d1: { deps: { n1: { name: 'N1', keys: ['k1'], data: { pageId: 'p1' } } } },
    } as any);
    editorService.get.mockImplementation((k: string) => {
      if (k === 'root')
        return {
          items: [
            { id: 'p1', name: 'page1' },
            { id: 'p2', name: 'page2' },
          ],
        };
      return null;
    });

    const wrapper = mount(DataSourceList);
    const list = wrapper.findComponent({ name: 'TreeStub' }).props('data') as any[];
    expect(list[0].items).toHaveLength(1);
    expect(list[0].items[0].items.length).toBeGreaterThan(0);
  });

  test('filter 空关键字与名称匹配', () => {
    const wrapper = mount(DataSourceList);
    (wrapper.vm as any).filter('');
    (wrapper.vm as any).filter('D1');
    expect(wrapper.findComponent({ name: 'TreeStub' }).props('data')).toHaveLength(1);
  });

  test('键盘导航: 注册命令与容器，卸载时注销', async () => {
    const wrapper = mount(DataSourceList);
    await nextTick();

    expect(keybindingService.registerCommand).toHaveBeenCalledTimes(8);
    expect(keybindingService.registerEl).toHaveBeenCalledWith('data-source-panel', expect.anything());

    wrapper.unmount();
    expect(keybindingService.unregisterCommand).toHaveBeenCalledTimes(8);
    expect(keybindingService.unregisterEl).toHaveBeenCalledWith('data-source-panel');
  });

  test('键盘导航: down 聚焦下一个节点，组件节点同时选中画布组件', async () => {
    depService.getTargets.mockReturnValue({
      d1: { deps: { n1: { name: 'N1', keys: ['k1'], data: { pageId: 'p1' } } } },
    } as any);
    const stageSelect = vi.fn();
    editorService.get.mockImplementation((k: string) => {
      if (k === 'root') return { items: [{ id: 'p1', name: 'page1' }] };
      if (k === 'stage') return { select: stageSelect };
      return null;
    });

    mount(DataSourceList);
    nodeStatusMap.value = new Map([
      ['d1', mkStatus(true, true, true)],
      ['d1_p1_n1', mkStatus(true, false)],
      ['d1_p1_n1_k1', mkStatus(true, false)],
    ]);

    await handlers['data-source-panel-nav-down'](keyEv());

    expect(nodeStatusMap.value.get('d1')!.selected).toBe(false);
    expect(nodeStatusMap.value.get('d1_p1_n1')!.selected).toBe(true);
    expect(editorService.select).toHaveBeenCalledWith('n1');
    expect(stageSelect).toHaveBeenCalledWith('n1');
  });

  test('键盘导航: 聚焦非组件节点时不选中画布组件', async () => {
    depService.getTargets.mockReturnValue({
      d1: { deps: { n1: { name: 'N1', keys: ['k1'], data: { pageId: 'p1' } } } },
    } as any);

    mount(DataSourceList);
    nodeStatusMap.value = new Map([
      ['d1', mkStatus(true, true)],
      ['d1_p1_n1', mkStatus(true, true, true)],
      ['d1_p1_n1_k1', mkStatus(true, false)],
    ]);

    await handlers['data-source-panel-nav-down'](keyEv());

    expect(nodeStatusMap.value.get('d1_p1_n1_k1')!.selected).toBe(true);
    expect(editorService.select).not.toHaveBeenCalled();
  });

  test('键盘导航: 无选中节点时 down 聚焦首个节点', async () => {
    mount(DataSourceList);
    nodeStatusMap.value = new Map([['d1', mkStatus(true, false)]]);

    await handlers['data-source-panel-nav-down'](keyEv());

    expect(nodeStatusMap.value.get('d1')!.selected).toBe(true);
  });

  test('键盘导航: ctrl + left 全部折叠', async () => {
    mount(DataSourceList);
    nodeStatusMap.value = new Map([
      ['d1', mkStatus(true, true, true)],
      ['d1_p1_n1', mkStatus(true, true)],
    ]);

    await handlers['data-source-panel-nav-left'](keyEv({ ctrlKey: true }));

    expect(nodeStatusMap.value.get('d1')!.expand).toBe(false);
    expect(nodeStatusMap.value.get('d1_p1_n1')!.expand).toBe(false);
  });

  test('键盘导航: enter 打开数据源的编辑 / 查看', async () => {
    const wrapper = mount(DataSourceList);
    nodeStatusMap.value = new Map([['d1', mkStatus(true, false, true)]]);

    await handlers['data-source-panel-nav-enter'](keyEv());

    expect(wrapper.emitted('edit')?.[0]?.[0]).toBe('d1');
  });

  test('键盘导航: enter 在非数据源节点上不触发编辑', async () => {
    depService.getTargets.mockReturnValue({
      d1: { deps: { n1: { name: 'N1', keys: ['k1'], data: { pageId: 'p1' } } } },
    } as any);

    const wrapper = mount(DataSourceList);
    nodeStatusMap.value = new Map([
      ['d1', mkStatus(true, true)],
      ['d1_p1_n1', mkStatus(true, false, true)],
    ]);

    await handlers['data-source-panel-nav-enter'](keyEv());

    expect(wrapper.emitted('edit')).toBeFalsy();
  });

  test('键盘导航: 失焦后清除选中样式', async () => {
    const wrapper = mount(DataSourceList);
    await nextTick();
    nodeStatusMap.value = new Map([
      ['d1', mkStatus(true, false, true)],
      ['d1_p1_n1', mkStatus(true, false, false)],
    ]);

    wrapper.find('.fake-tree').element.dispatchEvent(new Event('blur'));

    expect(nodeStatusMap.value.get('d1')!.selected).toBe(false);
  });
});
