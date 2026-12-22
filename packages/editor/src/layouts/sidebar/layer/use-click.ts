import { computed, type ComputedRef, nextTick, type Ref, type ShallowRef } from 'vue';
import { throttle } from 'lodash-es';

import { Id, MNode } from '@tmagic/core';
import { getElById, isPageOrFragment } from '@tmagic/utils';

import type { LayerNodeStatus, Services, TreeNodeData } from '@editor/type';
import { UI_SELECT_MODE_EVENT_NAME } from '@editor/utils/const';
import { updateStatus } from '@editor/utils/tree';

import LayerMenu from './LayerMenu.vue';

export const useClick = (
  { editorService, stageOverlayService, uiService }: Services,
  isCtrlKeyDown: Ref<boolean>,
  nodeStatusMap: ComputedRef<Map<Id, LayerNodeStatus> | undefined>,
  menuRef: ShallowRef<InstanceType<typeof LayerMenu> | null>,
) => {
  const isMultiSelect = computed(
    () => !editorService.get('disabledMultiSelect') && (isCtrlKeyDown.value || editorService.get('alwaysMultiSelect')),
  );

  const isNodeCanSelect = async (data: TreeNodeData) => {
    const canSelect = stageOverlayService.get('stageOptions')?.canSelect;
    if (!canSelect) return true;

    const doc = editorService.get('stage')?.renderer?.contentWindow?.document;
    if (!doc) return true;

    const el = getElById()(doc, data.id);
    if (!el) return true;

    return Boolean(await canSelect(el));
  };

  /** 单选节点并同步画布与 overlay（不含 canSelect 校验与多选判断） */
  const selectOnStage = async (data: MNode) => {
    await editorService.select(data);
    editorService.get('stage')?.select(data.id);
    stageOverlayService.get('stage')?.select(data.id);
  };

  /** 多选指定 id 列表并同步画布与 overlay */
  const selectNodes = (ids: Id[]) => {
    editorService.multiSelect(ids);
    editorService.get('stage')?.multiSelect(ids);
    stageOverlayService.get('stage')?.multiSelect(ids);
  };

  /** 单选指定节点（受 canSelect 约束），供键盘导航等非点击场景使用 */
  const selectNode = async (data: TreeNodeData) => {
    if (!(await isNodeCanSelect(data))) return;
    await selectOnStage(data);
  };

  /** shift + 上下：把目标节点并入当前多选；不支持多选或目标为页面时退化为单选 */
  const extendSelect = async (data: TreeNodeData) => {
    if (editorService.get('disabledMultiSelect') || isPageOrFragment(data as MNode)) {
      await selectNode(data);
      return;
    }

    const ids = (editorService.get('nodes') || []).filter((item) => !isPageOrFragment(item)).map((item) => item.id);
    if (!ids.includes(data.id)) ids.push(data.id);

    selectNodes(ids);
  };

  // 触发画布选中
  const select = async (data: MNode) => {
    if (!data.id) {
      throw new Error('没有id');
    }

    if (isMultiSelect.value) {
      multiSelect(data);
    } else {
      await selectOnStage(data);
    }
  };

  const multiSelect = async (data: MNode) => {
    if (isPageOrFragment(data)) {
      return;
    }

    const nodes = editorService.get('nodes') || [];

    const newNodes: Id[] = [];
    let isCancel = false;
    nodes.forEach((node) => {
      if (node.id === data.id) {
        isCancel = true;
        return;
      }

      if (isPageOrFragment(node)) {
        return;
      }

      newNodes.push(node.id);
    });

    // 只剩一个不能取消选中
    if (!isCancel || newNodes.length === 0) {
      newNodes.push(data.id);
    }

    selectNodes(newNodes);
  };

  const throttleTime = 300;
  // 鼠标在组件树移动触发高亮
  const highlightHandler: (event: MouseEvent, data: TreeNodeData) => void = throttle(
    (event: MouseEvent, data: TreeNodeData) => {
      highlight(data);
    },
    throttleTime,
  );

  // 触发画布高亮
  const highlight = (data: TreeNodeData) => {
    editorService.highlight(data);
    editorService.get('stage')?.highlight(data.id);
    stageOverlayService.get('stage')?.highlight(data.id);
  };

  const nodeClickHandler = (event: MouseEvent, data: TreeNodeData): void => {
    if (!nodeStatusMap?.value) return;

    if (uiService.get('uiSelectMode')) {
      document.dispatchEvent(new CustomEvent(UI_SELECT_MODE_EVENT_NAME, { detail: data }));
      return;
    }

    if (data.items && data.items.length > 0 && !isMultiSelect.value) {
      updateStatus(nodeStatusMap.value, data.id, {
        expand: true,
      });
    }

    nextTick(async () => {
      if (!(await isNodeCanSelect(data))) return;

      select(data);
    });
  };

  const nodeDblclickHandler = (event: MouseEvent, data: TreeNodeData): void => {
    if (!nodeStatusMap?.value) return;

    if (uiService.get('uiSelectMode')) return;

    // 双击切换展开/收起状态
    if (data.items && data.items.length > 0) {
      const status = nodeStatusMap.value.get(data.id);
      updateStatus(nodeStatusMap.value, data.id, {
        expand: !status?.expand,
      });
    }
  };

  return {
    menuRef,

    /** 单选指定节点（含 canSelect 校验），供键盘导航等非点击场景复用 */
    selectNode,

    /** 多选指定 id 列表，供键盘导航等非点击场景复用 */
    selectNodes,

    /** shift + 上下扩展多选，供键盘导航复用 */
    extendSelect,

    nodeClickHandler,

    nodeDblclickHandler,

    nodeContentMenuHandler(event: MouseEvent, data: TreeNodeData): void {
      event.preventDefault();

      const nodes = editorService.get('nodes') || [];
      if (nodes.length < 2 || !nodes.includes(data)) {
        nodeClickHandler(event, data);
      }

      menuRef.value?.show(event);
    },

    highlightHandler,
  };
};
