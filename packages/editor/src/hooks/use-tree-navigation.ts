import { type ComputedRef, nextTick, onBeforeUnmount, type Ref, type ShallowRef, watchEffect } from 'vue';

import type { Id } from '@tmagic/core';

import type { IsExpandableFunction, LayerNodeStatus, Services, TreeNodeData } from '@editor/type';
import { defaultIsExpandable, updateStatus } from '@editor/utils/tree';

export interface UseTreeNavigationOptions {
  /** keybinding 容器名，见 {@link KeyBindingContainerKey}；命令名为 `${containerKey}-nav-${key}` */
  containerKey: string;
  /** 树组件实例：用于注册 keybinding 容器，以及把聚焦项滚动到可视区域 */
  container: ShallowRef<{ $el?: HTMLElement } | null>;
  nodeStatusMap: Ref<Map<Id, LayerNodeStatus> | undefined> | ComputedRef<Map<Id, LayerNodeStatus> | undefined>;
  /** 树的根节点列表，按渲染顺序 */
  getRoots: () => TreeNodeData[];
  /** 当前聚焦（选中）节点 id；默认取 nodeStatusMap 中 selected 的节点 */
  getCurrentId?: () => Id | undefined;
  /** 聚焦（选中）指定节点；默认只更新 nodeStatusMap 的 selected */
  focusNode?: (node: TreeNodeData) => void | Promise<void>;
  /** 聚焦后的附加行为，如同步选中画布组件 */
  onFocus?: (node: TreeNodeData) => void | Promise<void>;
  /** enter：触发当前聚焦节点的默认操作，如打开编辑 / 查看；不传则无操作 */
  onEnter?: (node: TreeNodeData) => void;
  /** 容器失焦时的收尾行为，如清除键盘导航留下的选中样式；不传则不监听 */
  onBlur?: () => void;
  /** shift + 上下：把目标节点并入当前多选；不传则与普通移动一致 */
  extendSelect?: (node: TreeNodeData) => void | Promise<void>;
  /** ctrl + left：全部折叠；默认把 nodeStatusMap 中所有节点收起 */
  collapseAll?: () => void;
  /** 自定义节点是否可展开的判断函数，需与树渲染保持一致 */
  isExpandable?: IsExpandableFunction;
  /** 是否由本 hook 注册 keybinding 容器，图层面板已由 use-keybinding 注册 */
  registerContainer?: boolean;
}

/**
 * 组件树键盘导航，键位对齐 VSCode 树形列表：
 * - up / down：在可见节点间移动聚焦项
 * - home / end：聚焦首个 / 末个可见节点
 * - left：已展开则收起，否则聚焦父节点；ctrl + left 全部折叠
 * - right：未展开则展开，否则聚焦第一个可见子节点
 * - space：切换展开 / 收起
 * - enter：触发当前聚焦节点的默认操作（由 onEnter 决定，不支持的面板无操作）
 * - shift + up / down：扩展多选（由 extendSelect 决定，不支持多选的面板等同普通移动）
 *
 * 键位只注册无修饰键，修饰键（shift / ctrl）由命令内部按事件状态判断：
 * keycon 对同一次按键会同时触发 `keydown.up` 与 `keydown.shift.up`，
 * 分别注册会导致两个命令同时执行。
 */
export const useTreeNavigation = ({ keybindingService }: Services, options: UseTreeNavigationOptions) => {
  const { containerKey, container, nodeStatusMap, getRoots, isExpandable, extendSelect, onFocus, onEnter, onBlur } =
    options;
  const { registerContainer = true } = options;

  const canExpand = (data: TreeNodeData, map: Map<Id, LayerNodeStatus>) =>
    (isExpandable || defaultIsExpandable)(data, map);

  const getCurrentId =
    options.getCurrentId ??
    (() => {
      const map = nodeStatusMap.value;
      if (!map) return undefined;

      for (const [id, status] of map) {
        if (status.selected) return id;
      }
      return undefined;
    });

  const focusNode =
    options.focusNode ??
    ((node: TreeNodeData) => {
      const map = nodeStatusMap.value;
      if (!map) return;

      for (const [id, status] of map) {
        status.selected = id === node.id;
      }
    });

  const collapseAll =
    options.collapseAll ??
    (() => {
      const map = nodeStatusMap.value;
      if (!map) return;

      for (const [, status] of map) {
        status.expand = false;
      }
    });

  /** 按渲染顺序收集当前可见的节点，以及每个节点在树结构中的父节点 */
  const getRows = () => {
    const map = nodeStatusMap.value;
    const rows: TreeNodeData[] = [];
    const parents = new Map<Id, TreeNodeData>();

    if (!map) return { rows, parents, map };

    const collectParents = (node: TreeNodeData) => {
      (node.items || []).forEach((child) => {
        parents.set(child.id, node);
        collectParents(child);
      });
    };

    const walk = (node: TreeNodeData) => {
      const status = map.get(node.id);
      if (!status?.visible) return;

      rows.push(node);

      if (status.expand && canExpand(node, map)) {
        (node.items || []).forEach(walk);
      }
    };

    getRoots().forEach((root) => {
      collectParents(root);
      walk(root);
    });

    return { rows, parents, map };
  };

  /** 将节点滚动到可视区域 */
  const scrollIntoView = async (id: Id) => {
    await nextTick();
    const root: HTMLElement | undefined = container.value?.$el;
    if (!root?.querySelectorAll) return;

    const el = Array.from(root.querySelectorAll<HTMLElement>('[data-node-id]')).find(
      (item) => `${item.dataset.nodeId}` === `${id}`,
    );
    el?.scrollIntoView?.({ block: 'nearest' });
  };

  const focus = async (node: TreeNodeData) => {
    await focusNode(node);
    await onFocus?.(node);
    await scrollIntoView(node.id);
  };

  const move = (offset: number) => async (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const { rows } = getRows();
    if (!rows.length) return;

    const index = rows.findIndex((item) => `${item.id}` === `${getCurrentId()}`);
    const target = rows[index === -1 ? 0 : index + offset];
    if (!target) return;

    if (e.shiftKey && extendSelect) {
      await extendSelect(target);
      await scrollIntoView(target.id);
    } else {
      await focus(target);
    }
  };

  const jump = (toLast: boolean) => async (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const { rows } = getRows();
    const target = toLast ? rows[rows.length - 1] : rows[0];
    if (!target) return;

    await focus(target);
  };

  const getCurrentRow = () => {
    const { rows, parents, map } = getRows();
    const id = getCurrentId();
    return { node: rows.find((item) => `${item.id}` === `${id}`), parents, map };
  };

  const collapse = async (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) {
      collapseAll();
      return;
    }
    if (e.altKey) return;

    const { node, parents, map } = getCurrentRow();
    if (!map || !node) return;

    const status = map.get(node.id);
    if (status?.expand && canExpand(node, map)) {
      updateStatus(map, node.id, { expand: false });
      return;
    }

    const parent = parents.get(node.id);
    if (parent && map.get(parent.id)?.visible) await focus(parent);
  };

  const expand = async (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const { node, map } = getCurrentRow();
    if (!map || !node || !canExpand(node, map)) return;

    if (!map.get(node.id)?.expand) {
      updateStatus(map, node.id, { expand: true });
      return;
    }

    const firstChild = (node.items || []).find((item: TreeNodeData) => map.get(item.id)?.visible);
    if (firstChild) await focus(firstChild);
  };

  const toggleExpand = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const { node, map } = getCurrentRow();
    if (!map || !node || !canExpand(node, map)) return;

    updateStatus(map, node.id, { expand: !map.get(node.id)?.expand });
  };

  const enter = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const { node } = getCurrentRow();
    if (node) onEnter?.(node);
  };

  const getCommandName = (key: string) => `${containerKey}-nav-${key}`;

  const commands: [string, (e: KeyboardEvent) => void | Promise<void>][] = [
    ['up', move(-1)],
    ['down', move(1)],
    ['home', jump(false)],
    ['end', jump(true)],
    ['left', collapse],
    ['right', expand],
    ['space', toggleExpand],
    ['enter', enter],
  ];

  commands.forEach(([key, handler]) => {
    keybindingService.registerCommand(getCommandName(key), handler);
  });

  keybindingService.register(
    commands.map(([key]) => ({
      command: getCommandName(key),
      keybinding: key,
      when: [[containerKey, 'keydown']] as [string, 'keydown'][],
    })),
  );

  if (registerContainer) {
    watchEffect(() => {
      const el = container.value?.$el;
      if (el) {
        keybindingService.registerEl(containerKey, el);
      } else {
        keybindingService.unregisterEl(containerKey);
      }
    });
  }

  if (onBlur) {
    watchEffect((onCleanup) => {
      const el = container.value?.$el;
      if (!el) return;

      el.addEventListener('blur', onBlur);
      onCleanup(() => el.removeEventListener('blur', onBlur));
    });
  }

  onBeforeUnmount(() => {
    commands.forEach(([key]) => keybindingService.unregisterCommand(getCommandName(key)));

    if (registerContainer) {
      keybindingService.unregisterEl(containerKey);
    }
  });
};
