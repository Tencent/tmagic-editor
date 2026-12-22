/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { computed, nextTick, ref, shallowRef } from 'vue';

import { useClick } from '@editor/layouts/sidebar/layer/use-click';
import { updateStatus } from '@editor/utils/tree';

vi.mock('@editor/utils/tree', () => ({
  updateStatus: vi.fn(),
}));

vi.mock('@tmagic/utils', async () => {
  const actual = await vi.importActual<any>('@tmagic/utils');
  return {
    ...actual,
    getElById: () => (_doc: any, id: any) => (id === 'no-el' ? null : { id }),
  };
});

const mkServices = () => {
  const stage = { select: vi.fn(), multiSelect: vi.fn(), highlight: vi.fn() };
  const overlayStage = { select: vi.fn(), multiSelect: vi.fn(), highlight: vi.fn() };
  const editorState: Record<string, any> = {
    disabledMultiSelect: false,
    alwaysMultiSelect: false,
    nodes: [],
    stage,
  };
  const editorService = {
    get: vi.fn((k: string) => editorState[k]),
    select: vi.fn(),
    multiSelect: vi.fn(),
    highlight: vi.fn(),
  };
  const stageOverlayService = {
    get: vi.fn((k: string) => {
      if (k === 'stage') return overlayStage;
      if (k === 'stageOptions') return { canSelect: undefined };
      return null;
    }),
  };
  const uiService = {
    get: vi.fn(() => false),
  };
  return { editorService, stageOverlayService, uiService, editorState, stage, overlayStage };
};

// eslint-disable-next-line @typescript-eslint/consistent-type-assertions
const mouseEv = {} as MouseEvent;

const nodeData = (extra: any = {}): any => ({ ...extra });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useClick', () => {
  test('select 单选: 调用 editorService.select / stage.select', async () => {
    const services = mkServices();
    const isCtrl = ref(false);
    const nodeStatusMap = computed(() => new Map());
    const menuRef = shallowRef(null);
    const { nodeClickHandler } = useClick(services as any, isCtrl, nodeStatusMap, menuRef);
    nodeClickHandler(mouseEv, nodeData({ id: 'a', items: [], type: 'node' }));
    await nextTick();
    await new Promise((r) => setTimeout(r, 0));
    expect(services.editorService.select).toHaveBeenCalled();
    expect(services.stage.select).toHaveBeenCalledWith('a');
  });

  test('uiSelectMode 模式 触发自定义事件', () => {
    const services = mkServices();
    services.uiService.get = vi.fn(() => true);
    const dispatchSpy = vi.spyOn(document, 'dispatchEvent');
    const { nodeClickHandler } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    nodeClickHandler(mouseEv, nodeData({ id: 'a', type: 'node' }));
    expect(dispatchSpy).toHaveBeenCalled();
    dispatchSpy.mockRestore();
  });

  test('多选模式 切换 multiSelect', async () => {
    const services = mkServices();
    services.editorState.alwaysMultiSelect = true;
    services.editorState.nodes = [{ id: 'b', type: 'node' }];
    const { nodeClickHandler } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    nodeClickHandler(mouseEv, nodeData({ id: 'a', type: 'node' }));
    await nextTick();
    await new Promise((r) => setTimeout(r, 0));
    expect(services.editorService.multiSelect).toHaveBeenCalled();
  });

  test('多选模式 + isPage data 时不操作', async () => {
    const services = mkServices();
    services.editorState.alwaysMultiSelect = true;
    const { nodeClickHandler } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    nodeClickHandler(mouseEv, nodeData({ id: 'p', type: 'page', items: [] }));
    await nextTick();
    expect(services.editorService.multiSelect).not.toHaveBeenCalled();
  });

  test('node items 存在且非多选 则展开节点', () => {
    const services = mkServices();
    const map = new Map();
    const { nodeClickHandler } = useClick(
      services as any,
      ref(false),
      computed(() => map),
      shallowRef(null),
    );
    nodeClickHandler(mouseEv, nodeData({ id: 'a', items: [{ id: 'b' }], type: 'node' }));
    expect(updateStatus).toHaveBeenCalledWith(map, 'a', { expand: true });
  });

  test('nodeDblclickHandler 切换展开状态', () => {
    const services = mkServices();
    const map: any = new Map([['a', { expand: false }]]);
    const { nodeDblclickHandler } = useClick(
      services as any,
      ref(false),
      computed(() => map),
      shallowRef(null),
    );
    nodeDblclickHandler(mouseEv, nodeData({ id: 'a', items: [{ id: 'b' }] }));
    expect(updateStatus).toHaveBeenCalledWith(map, 'a', { expand: true });
  });

  test('nodeContextMenuHandler 显示菜单', () => {
    const services = mkServices();
    const menuRef: any = shallowRef({ show: vi.fn() });
    const { nodeContentMenuHandler } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      menuRef,
    );
    const ev: any = { preventDefault: vi.fn() };
    nodeContentMenuHandler(ev, nodeData({ id: 'a', type: 'node' }));
    expect(ev.preventDefault).toHaveBeenCalled();
    expect(menuRef.value.show).toHaveBeenCalledWith(ev);
  });

  test('select 抛错: data 没有 id', async () => {
    const services = mkServices();
    services.editorState.alwaysMultiSelect = false;
    const onUnhandled = vi.fn();
    process.on('unhandledRejection', onUnhandled);
    const { nodeClickHandler } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    nodeClickHandler(mouseEv, nodeData({ type: 'node' }));
    await nextTick();
    await new Promise((r) => setTimeout(r, 0));
    process.off('unhandledRejection', onUnhandled);
    expect(services.editorService.select).not.toHaveBeenCalled();
  });

  test('canSelect 函数返回 false 时不选中', async () => {
    const services = mkServices();
    services.stageOverlayService.get = vi.fn((k: string) => {
      if (k === 'stageOptions') return { canSelect: () => false };
      return { select: vi.fn(), multiSelect: vi.fn(), highlight: vi.fn() };
    });
    services.editorState.stage = {
      ...services.stage,
      renderer: { contentWindow: { document: {} } },
    };
    const { nodeClickHandler } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    nodeClickHandler(mouseEv, nodeData({ id: 'a', type: 'node' }));
    await nextTick();
    await new Promise((r) => setTimeout(r, 0));
    expect(services.editorService.select).not.toHaveBeenCalled();
  });

  test('highlightHandler 被节流但最终触发', async () => {
    const services = mkServices();
    const { highlightHandler } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    highlightHandler(mouseEv, nodeData({ id: 'a' }));
    await new Promise((r) => setTimeout(r, 0));
    expect(services.editorService.highlight).toHaveBeenCalled();
  });

  test('selectNode 单选并同步画布与 overlay', async () => {
    const services = mkServices();
    const { selectNode } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    await selectNode(nodeData({ id: 'a', type: 'node' }));
    expect(services.editorService.select).toHaveBeenCalled();
    expect(services.stage.select).toHaveBeenCalledWith('a');
    expect(services.overlayStage.select).toHaveBeenCalledWith('a');
  });

  test('selectNode 受 canSelect 约束', async () => {
    const services = mkServices();
    services.stageOverlayService.get = vi.fn((k: string) => {
      if (k === 'stageOptions') return { canSelect: () => false };
      return { select: vi.fn(), multiSelect: vi.fn(), highlight: vi.fn() };
    });
    services.editorState.stage = {
      ...services.stage,
      renderer: { contentWindow: { document: {} } },
    };
    const { selectNode } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    await selectNode(nodeData({ id: 'a', type: 'node' }));
    expect(services.editorService.select).not.toHaveBeenCalled();
  });

  test('selectNodes 多选指定 id 列表', () => {
    const services = mkServices();
    const { selectNodes } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    selectNodes(['a', 'b']);
    expect(services.editorService.multiSelect).toHaveBeenCalledWith(['a', 'b']);
    expect(services.stage.multiSelect).toHaveBeenCalledWith(['a', 'b']);
    expect(services.overlayStage.multiSelect).toHaveBeenCalledWith(['a', 'b']);
  });

  test('extendSelect 把目标节点并入当前多选', async () => {
    const services = mkServices();
    services.editorState.nodes = [
      { id: 'a', type: 'node' },
      { id: 'p', type: 'page' },
    ];
    const { extendSelect } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    await extendSelect(nodeData({ id: 'b', type: 'node' }));
    expect(services.editorService.multiSelect).toHaveBeenCalledWith(['a', 'b']);
  });

  test('extendSelect 已选中的节点不重复加入', async () => {
    const services = mkServices();
    services.editorState.nodes = [{ id: 'a', type: 'node' }];
    const { extendSelect } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    await extendSelect(nodeData({ id: 'a', type: 'node' }));
    expect(services.editorService.multiSelect).toHaveBeenCalledWith(['a']);
  });

  test('extendSelect 目标为页面时退化为单选', async () => {
    const services = mkServices();
    const { extendSelect } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    await extendSelect(nodeData({ id: 'p', type: 'page', items: [] }));
    expect(services.editorService.multiSelect).not.toHaveBeenCalled();
    expect(services.editorService.select).toHaveBeenCalled();
  });

  test('extendSelect 在 disabledMultiSelect 时退化为单选', async () => {
    const services = mkServices();
    services.editorState.disabledMultiSelect = true;
    const { extendSelect } = useClick(
      services as any,
      ref(false),
      computed(() => new Map()),
      shallowRef(null),
    );
    await extendSelect(nodeData({ id: 'b', type: 'node' }));
    expect(services.editorService.multiSelect).not.toHaveBeenCalled();
    expect(services.editorService.select).toHaveBeenCalled();
  });
});
