/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
/**
 * 回归用例：组件树在 add 后的选中态
 *
 * 问题现象：editorService.add(..., { doNotSelect: true }) 后，真实选中节点不变，
 * 但组件树把新节点及其子孙全部标成 selected，出现与画布不一致的批量选中。
 * 根因：addHandler 写入节点状态时把 selected 写死为 true，且 add 事件晚于 select，
 * 后续 watch(nodes) 不会再跑一遍来纠正。
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { reactive } from 'vue';

import { useNodeStatus } from '@editor/layouts/sidebar/layer/use-node-status';

vi.mock('@tmagic/utils', async () => {
  const actual = await vi.importActual<any>('@tmagic/utils');
  return {
    ...actual,
    getNodePath: vi.fn(() => []),
  };
});

vi.mock('@editor/utils/tree', () => ({
  updateStatus: vi.fn((map: Map<any, any>, id: any, status: any) => {
    const cur = map.get(id) || {};
    map.set(id, { ...cur, ...status });
  }),
}));

let editorState: Record<string, any>;
const editorEvents: Record<string, ((..._args: any[]) => any)[]> = {};
const mkEditorService = () => ({
  get: vi.fn((k: string) => editorState[k]),
  on: vi.fn((evt: string, fn: any) => {
    editorEvents[evt] ||= [];
    editorEvents[evt].push(fn);
  }),
  off: vi.fn((evt: string, fn: any) => {
    if (editorEvents[evt]) editorEvents[evt] = editorEvents[evt].filter((f) => f !== fn);
  }),
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.keys(editorEvents).forEach((k) => delete editorEvents[k]);
  editorState = reactive({
    page: { id: 'p1', type: 'page', items: [{ id: 'n1', type: 'node' }] },
    nodes: [{ id: 'n1' }],
  });
});

describe('useNodeStatus add 后选中态与 editorService.nodes 一致', () => {
  test('doNotSelect 连续 add 后，组件树仍只选中原来的节点', () => {
    const editorService = mkEditorService();
    const { nodeStatusMap } = useNodeStatus({ editorService } as any);

    editorEvents.add[0]([{ id: 'ai-1', type: 'text' }]);
    editorEvents.add[0]([
      {
        id: 'ai-2',
        type: 'container',
        items: [
          { id: 'ai-2-child', type: 'text' },
          { id: 'ai-2-nested', type: 'container', items: [{ id: 'ai-2-nested-child', type: 'text' }] },
        ],
      },
    ]);

    const selectedIds = [...(nodeStatusMap.value?.entries() || [])]
      .filter(([, status]) => status.selected)
      .map(([id]) => id);

    expect(selectedIds).toEqual(['n1']);
    expect(nodeStatusMap.value?.get('ai-1')?.selected).toBe(false);
    expect(nodeStatusMap.value?.get('ai-2')?.selected).toBe(false);
    expect(nodeStatusMap.value?.get('ai-2-child')?.selected).toBe(false);
    expect(nodeStatusMap.value?.get('ai-2-nested')?.selected).toBe(false);
    expect(nodeStatusMap.value?.get('ai-2-nested-child')?.selected).toBe(false);
  });
});
