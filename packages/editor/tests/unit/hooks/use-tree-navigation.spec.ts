/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { computed, defineComponent, h, shallowRef } from 'vue';
import { mount } from '@vue/test-utils';

import { useTreeNavigation } from '@editor/hooks/use-tree-navigation';
import type { LayerNodeStatus, TreeNodeData } from '@editor/type';

const mkNode = (id: string, items?: TreeNodeData[], type = 'node'): TreeNodeData => {
  const node: TreeNodeData = { id, name: id, type, ...(items ? { items } : {}) };
  return node;
};

const mkStatus = (visible = true, expand = false): LayerNodeStatus => ({
  visible,
  expand,
  selected: false,
  draggable: true,
});

/**
 * page
 *  ├─ a (容器)
 *  │   ├─ a1
 *  │   └─ a2
 *  └─ b
 */
const page = mkNode('page', [mkNode('a', [mkNode('a1'), mkNode('a2')]), mkNode('b')], 'page');

const mkServices = () => {
  const handlers: Record<string, (e: KeyboardEvent) => void | Promise<void>> = {};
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

  return { keybindingService, handlers };
};

const mkStatusMap = (entries: [string, LayerNodeStatus][]) => computed(() => new Map(entries));

const keyEv = (extra: Partial<KeyboardEvent> = {}): KeyboardEvent => {
  const event: Partial<KeyboardEvent> = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...extra };
  return event as KeyboardEvent;
};

const mountNavigation = (
  services: ReturnType<typeof mkServices>,
  nodeStatusMap: any,
  overrides: Record<string, any> = {},
) => {
  const focusNode = vi.fn();
  const extendSelect = vi.fn();
  const collapseAll = vi.fn();
  const onEnter = vi.fn();
  const scrollIntoView = vi.fn();

  const container = shallowRef({
    $el: {
      querySelectorAll: () => [{ dataset: { nodeId: 'a1' }, scrollIntoView }],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  } as any);

  const current = { id: undefined as string | undefined };

  const wrapper = mount(
    defineComponent({
      setup() {
        useTreeNavigation(services as any, {
          containerKey: 'layer-panel',
          container,
          nodeStatusMap,
          getRoots: () => [page],
          getCurrentId: () => current.id,
          focusNode,
          extendSelect,
          collapseAll,
          onEnter,
          ...overrides,
        });
        return () => h('div');
      },
    }),
  );

  return { wrapper, focusNode, extendSelect, collapseAll, onEnter, scrollIntoView, container, current };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useTreeNavigation', () => {
  test('注册 8 个命令与 keybinding、注册容器，卸载时注销', () => {
    const services = mkServices();
    const { wrapper } = mountNavigation(services, mkStatusMap([['page', mkStatus(true, true)]]));

    expect(services.keybindingService.registerCommand).toHaveBeenCalledTimes(8);
    expect(services.keybindingService.register).toHaveBeenCalledTimes(1);
    expect(services.keybindingService.registerEl).toHaveBeenCalledWith('layer-panel', expect.anything());

    const items = services.keybindingService.register.mock.calls[0][0];
    expect(items.map((item: any) => item.keybinding)).toEqual([
      'up',
      'down',
      'home',
      'end',
      'left',
      'right',
      'space',
      'enter',
    ]);
    items.forEach((item: any) => {
      expect(item.command.startsWith('layer-panel-nav-')).toBe(true);
      expect(item.when).toEqual([['layer-panel', 'keydown']]);
    });

    wrapper.unmount();
    expect(services.keybindingService.unregisterCommand).toHaveBeenCalledTimes(8);
    expect(services.keybindingService.unregisterEl).toHaveBeenCalledWith('layer-panel');
  });

  test('registerContainer 为 false 时不注册容器', () => {
    const services = mkServices();
    const { wrapper } = mountNavigation(services, mkStatusMap([['page', mkStatus(true, true)]]), {
      registerContainer: false,
    });

    expect(services.keybindingService.registerEl).not.toHaveBeenCalled();
    wrapper.unmount();
    expect(services.keybindingService.unregisterEl).not.toHaveBeenCalled();
  });

  test('容器销毁时注销 keybinding 容器', async () => {
    const services = mkServices();
    const { container } = mountNavigation(services, mkStatusMap([['page', mkStatus(true, true)]]));

    container.value = null;
    await new Promise((r) => setTimeout(r, 0));

    expect(services.keybindingService.unregisterEl).toHaveBeenCalledWith('layer-panel');
  });

  test('down / up 在可见节点间移动聚焦项', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
      ['b', mkStatus(true, false)],
    ]);
    const { focusNode, current } = mountNavigation(services, map);

    current.id = 'page';
    await services.handlers['layer-panel-nav-down'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a' }));

    current.id = 'a';
    await services.handlers['layer-panel-nav-down'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'b' }));

    current.id = 'b';
    await services.handlers['layer-panel-nav-up'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a' }));
  });

  test('已在首个节点时 up 不移动；无当前节点时落到首个节点', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
    ]);
    const { focusNode, current } = mountNavigation(services, map);

    current.id = 'page';
    await services.handlers['layer-panel-nav-up'](keyEv());
    expect(focusNode).not.toHaveBeenCalled();

    current.id = undefined;
    await services.handlers['layer-panel-nav-down'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'page' }));
  });

  test('不可见节点不参与导航', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(false, false)],
      ['b', mkStatus(true, false)],
    ]);
    const { focusNode, current } = mountNavigation(services, map);

    current.id = 'page';
    await services.handlers['layer-panel-nav-down'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'b' }));
  });

  test('home / end 聚焦首个 / 末个可见节点', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
      ['b', mkStatus(true, false)],
    ]);
    const { focusNode } = mountNavigation(services, map);

    await services.handlers['layer-panel-nav-end'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'b' }));

    await services.handlers['layer-panel-nav-home'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'page' }));
  });

  test('left：已展开则收起，未展开则聚焦父节点', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, true)],
      ['a1', mkStatus(true, false)],
      ['a2', mkStatus(true, false)],
      ['b', mkStatus(true, false)],
    ]);
    const { focusNode, current } = mountNavigation(services, map);

    current.id = 'a';
    await services.handlers['layer-panel-nav-left'](keyEv());
    expect(focusNode).not.toHaveBeenCalled();
    expect(map.value.get('a')!.expand).toBe(false);

    // a 已收起，再次 left 聚焦父节点 page
    await services.handlers['layer-panel-nav-left'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'page' }));
  });

  test('ctrl + left 走自定义 collapseAll', () => {
    const services = mkServices();
    const { collapseAll } = mountNavigation(services, mkStatusMap([['page', mkStatus(true, true)]]));

    services.handlers['layer-panel-nav-left'](keyEv({ ctrlKey: true }));
    expect(collapseAll).toHaveBeenCalled();
  });

  test('未传 collapseAll 时 ctrl + left 收起全部节点', () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, true)],
    ]);
    mountNavigation(services, map, { collapseAll: undefined });

    services.handlers['layer-panel-nav-left'](keyEv({ ctrlKey: true }));
    expect(map.value.get('page')!.expand).toBe(false);
    expect(map.value.get('a')!.expand).toBe(false);
  });

  test('默认 getCurrentId 取 nodeStatusMap 中 selected 的节点', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', { ...mkStatus(true, false), selected: true }],
      ['b', mkStatus(true, false)],
    ]);
    const { focusNode } = mountNavigation(services, map, { getCurrentId: undefined });

    await services.handlers['layer-panel-nav-down'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'b' }));
  });

  test('默认 focusNode 只更新 nodeStatusMap 的 selected，onFocus 在其后调用', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
    ]);
    const onFocus = vi.fn();
    mountNavigation(services, map, { focusNode: undefined, onFocus });

    await services.handlers['layer-panel-nav-down'](keyEv());

    expect(map.value.get('page')!.selected).toBe(true);
    expect(map.value.get('a')!.selected).toBe(false);
    expect(onFocus).toHaveBeenCalledWith(expect.objectContaining({ id: 'page' }));
  });

  test('容器失焦时触发 onBlur；未传 onBlur 时不监听', () => {
    const services = mkServices();
    const onBlur = vi.fn();
    const { wrapper, container } = mountNavigation(services, mkStatusMap([['page', mkStatus(true, true)]]), {
      onBlur,
    });

    const el = (container.value as any).$el;
    expect(el.addEventListener).toHaveBeenCalledWith('blur', onBlur);

    el.addEventListener.mock.calls[0][1]();
    expect(onBlur).toHaveBeenCalled();

    wrapper.unmount();
    expect(el.removeEventListener).toHaveBeenCalledWith('blur', onBlur);

    const other = mkServices();
    const { container: otherContainer } = mountNavigation(other, mkStatusMap([['page', mkStatus(true, true)]]));
    expect((otherContainer.value as any).$el.addEventListener).not.toHaveBeenCalled();
  });

  test('nodeStatusMap 为 undefined 时默认实现不操作', async () => {
    const services = mkServices();
    const onFocus = vi.fn();
    mountNavigation(
      services,
      { value: undefined },
      {
        getCurrentId: undefined,
        focusNode: undefined,
        collapseAll: undefined,
        onFocus,
      },
    );

    services.handlers['layer-panel-nav-left'](keyEv({ ctrlKey: true }));
    await services.handlers['layer-panel-nav-down'](keyEv());

    expect(onFocus).not.toHaveBeenCalled();
  });

  test('right：未展开则展开，已展开则聚焦第一个可见子节点', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
      ['a1', mkStatus(true, false)],
      ['a2', mkStatus(false, false)],
    ]);
    const { focusNode, current } = mountNavigation(services, map);

    current.id = 'a';
    await services.handlers['layer-panel-nav-right'](keyEv());
    expect(map.value.get('a')!.expand).toBe(true);
    expect(focusNode).not.toHaveBeenCalled();

    await services.handlers['layer-panel-nav-right'](keyEv());
    expect(focusNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a1' }));
  });

  test('right：不可展开的节点无操作', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['b', mkStatus(true, false)],
    ]);
    const { focusNode, current } = mountNavigation(services, map);

    current.id = 'b';
    await services.handlers['layer-panel-nav-right'](keyEv());
    expect(focusNode).not.toHaveBeenCalled();
  });

  test('space 切换展开 / 收起', () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
      ['a1', mkStatus(true, false)],
      ['a2', mkStatus(true, false)],
    ]);
    const { current } = mountNavigation(services, map);

    current.id = 'a';
    services.handlers['layer-panel-nav-space'](keyEv());
    expect(map.value.get('a')!.expand).toBe(true);

    services.handlers['layer-panel-nav-space'](keyEv());
    expect(map.value.get('a')!.expand).toBe(false);
  });

  test('enter 触发当前聚焦节点的 onEnter', () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
    ]);
    const { onEnter, current } = mountNavigation(services, map);

    current.id = 'a';
    services.handlers['layer-panel-nav-enter'](keyEv());
    expect(onEnter).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });

  test('enter：当前节点不在可见行或未传 onEnter 时无操作', () => {
    const services = mkServices();
    const map = mkStatusMap([['page', mkStatus(true, true)]]);
    const { onEnter, current } = mountNavigation(services, map);

    current.id = 'not-exist';
    services.handlers['layer-panel-nav-enter'](keyEv());
    expect(onEnter).not.toHaveBeenCalled();

    const other = mkServices();
    const { current: otherCurrent } = mountNavigation(other, map, { onEnter: undefined });
    otherCurrent.id = 'page';
    expect(() => other.handlers['layer-panel-nav-enter'](keyEv())).not.toThrow();
  });

  test('shift + down 走 extendSelect；未传时等同普通聚焦', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
      ['b', mkStatus(true, false)],
    ]);
    const { focusNode, extendSelect, current } = mountNavigation(services, map);

    current.id = 'a';
    await services.handlers['layer-panel-nav-down'](keyEv({ shiftKey: true }));
    expect(extendSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    expect(focusNode).not.toHaveBeenCalled();

    const other = mkServices();
    const { focusNode: focusNode2 } = mountNavigation(other, map, { extendSelect: undefined });
    other.handlers['layer-panel-nav-down'](keyEv({ shiftKey: true }));
    expect(focusNode2).toHaveBeenCalled();
  });

  test('带 ctrl / meta / alt 的按键不触发导航', async () => {
    const services = mkServices();
    const map = mkStatusMap([['page', mkStatus(true, true)]]);
    const { focusNode, extendSelect, onEnter, current } = mountNavigation(services, map);

    current.id = 'page';
    for (const command of ['up', 'down', 'home', 'end', 'right', 'space', 'enter']) {
      services.handlers[`layer-panel-nav-${command}`](keyEv({ ctrlKey: true }));
      services.handlers[`layer-panel-nav-${command}`](keyEv({ metaKey: true }));
      services.handlers[`layer-panel-nav-${command}`](keyEv({ altKey: true }));
      services.handlers[`layer-panel-nav-${command}`](keyEv({ altKey: true, shiftKey: true }));
    }
    services.handlers['layer-panel-nav-left'](keyEv({ altKey: true }));
    await new Promise((r) => setTimeout(r, 0));

    expect(focusNode).not.toHaveBeenCalled();
    expect(extendSelect).not.toHaveBeenCalled();
    expect(onEnter).not.toHaveBeenCalled();
  });

  test('聚焦后把节点滚动到可视区域', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, false)],
      ['a1', mkStatus(true, false)],
      ['a2', mkStatus(true, false)],
    ]);
    const { scrollIntoView, current } = mountNavigation(services, map);

    current.id = 'a';
    await services.handlers['layer-panel-nav-right'](keyEv());
    expect(scrollIntoView).not.toHaveBeenCalled();

    await services.handlers['layer-panel-nav-right'](keyEv());
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  test('nodeStatusMap 缺失或无根节点时不操作', async () => {
    const services = mkServices();
    const { focusNode } = mountNavigation(services, mkStatusMap([]), { getRoots: () => [] });

    await services.handlers['layer-panel-nav-down'](keyEv());
    await services.handlers['layer-panel-nav-home'](keyEv());
    await services.handlers['layer-panel-nav-left'](keyEv());
    await services.handlers['layer-panel-nav-right'](keyEv());
    services.handlers['layer-panel-nav-space'](keyEv());

    expect(focusNode).not.toHaveBeenCalled();
  });

  test('自定义 isExpandable 生效', async () => {
    const services = mkServices();
    const map = mkStatusMap([
      ['page', mkStatus(true, true)],
      ['a', mkStatus(true, true)],
      ['a1', mkStatus(true, false)],
      ['a2', mkStatus(true, false)],
    ]);
    const { focusNode, current } = mountNavigation(services, map, { isExpandable: () => false });

    current.id = 'a';
    await services.handlers['layer-panel-nav-right'](keyEv());
    expect(focusNode).not.toHaveBeenCalled();
  });

  test('当前节点不在可见行中时 left / right / space 不操作', async () => {
    const services = mkServices();
    const map = mkStatusMap([['page', mkStatus(true, true)]]);
    const { focusNode, current } = mountNavigation(services, map);

    current.id = 'not-exist';
    await services.handlers['layer-panel-nav-left'](keyEv());
    await services.handlers['layer-panel-nav-right'](keyEv());
    services.handlers['layer-panel-nav-space'](keyEv());

    expect(focusNode).not.toHaveBeenCalled();
    expect(map.value.get('page')!.expand).toBe(true);
  });
});
