/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, reactive, shallowRef } from 'vue';
import { mount } from '@vue/test-utils';

import { useSideBarActiveTab } from '@editor/hooks/use-side-bar-active-tab';
import type { SideBarSplitColumn, SideComponent } from '@editor/type';

const uiState: Record<string, any> = reactive({});
const uiService = {
  get: vi.fn((name: string) => uiState[name]),
  set: vi.fn((name: string, value: any) => {
    uiState[name] = value;
  }),
};

vi.mock('@editor/hooks/use-services', () => ({
  useServices: () => ({ uiService }),
}));

const createItem = (key: string, text = key.toUpperCase()): SideComponent => ({
  $key: key,
  text,
  type: 'component',
});

const setup = (options: {
  items?: SideComponent[];
  initialTabName?: string;
  showing?: string[];
  columns?: SideBarSplitColumn[];
  canSplit?: (key: string) => boolean;
}) => {
  const sideBarItems = shallowRef<SideComponent[]>(options.items ?? [createItem('a'), createItem('b')]);
  const showingBoxKeys = shallowRef<string[]>(options.showing ?? []);
  const splitColumns = shallowRef<SideBarSplitColumn[]>(options.columns ?? []);
  const canSplit = vi.fn(options.canSplit ?? (() => true));
  const closeSplit = vi.fn((key: string) => {
    splitColumns.value = splitColumns.value.filter((column) => column.key !== key);
  });
  if (options.initialTabName !== undefined) {
    uiState.sideBarActiveTabName = options.initialTabName;
  }

  let captured: ReturnType<typeof useSideBarActiveTab>;
  const wrapper = mount(
    defineComponent({
      setup() {
        captured = useSideBarActiveTab({
          sideBarItems: computed(() => sideBarItems.value),
          showingBoxKeys: computed(() => showingBoxKeys.value),
          splitColumns: computed(() => splitColumns.value),
          canSplit,
          closeSplit,
        });
        return () => h('div');
      },
    }),
  );

  return {
    wrapper,
    sideBarItems,
    showingBoxKeys,
    splitColumns,
    canSplit,
    closeSplit,
    result: computed(() => captured),
  };
};

describe('useSideBarActiveTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(uiState).forEach((key) => delete uiState[key]);
  });

  test('初始化时同步默认激活第一个 tab', () => {
    const {
      result: {
        value: { activeTabName, outKeys },
      },
    } = setup({ initialTabName: '' });

    expect(activeTabName.value).toBe('A');
    expect(outKeys.value).toEqual([]);
    expect(uiState.hideSlideBar).toBe(false);
  });

  test('outKeys 与 isSplit 整合浮窗与拆分列', () => {
    const { showingBoxKeys, result } = setup({
      columns: [{ key: 'a', width: 300 }],
    });
    const { outKeys, isSplit } = result.value;

    expect(outKeys.value).toEqual(['a']);
    expect(isSplit('a')).toBe(true);
    expect(isSplit('b')).toBe(false);

    showingBoxKeys.value = ['b'];
    expect(outKeys.value).toEqual(['b', 'a']);
  });

  test('tab 只剩一项且无拆分列时禁用拆分，有拆分列可退回时允许', () => {
    const { splitColumns, result } = setup({
      items: [createItem('a'), createItem('b')],
      showing: ['a'],
    });
    const { isSplitDisabled } = result.value;

    expect(isSplitDisabled('b')).toBe(true);

    splitColumns.value = [{ key: 'a', width: 300 }];
    expect(isSplitDisabled('b')).toBe(false);
  });

  test('tab 还有多项时是否可拆分取决于 canSplit', () => {
    const canSplit = vi.fn(() => false);
    const { result } = setup({ canSplit });

    expect(result.value.isSplitDisabled('a')).toBe(true);
    expect(canSplit).toHaveBeenCalledWith('a');
  });

  test('所有面板浮动离开且无拆分列可退回时隐藏侧栏', async () => {
    const { showingBoxKeys, result } = setup({ items: [createItem('a')], initialTabName: 'A' });
    const { activeTabName } = result.value;

    showingBoxKeys.value = ['a'];
    await nextTick();

    expect(activeTabName.value).toBe('');
    expect(uiState.hideSlideBar).toBe(true);
  });

  test('所有面板浮动离开时把最近拆分的列退回 tab', async () => {
    const { showingBoxKeys, splitColumns, closeSplit, result } = setup({
      items: [createItem('a'), createItem('b')],
      columns: [{ key: 'b', width: 300 }],
      initialTabName: 'A',
    });
    const { activeTabName } = result.value;

    showingBoxKeys.value = ['a'];
    await nextTick();

    expect(closeSplit).toHaveBeenCalledWith('b');
    expect(splitColumns.value).toEqual([]);
    expect(activeTabName.value).toBe('B');
    expect(uiState.hideSlideBar).not.toBe(true);
  });

  test('拆分导致全部离开且新列前有原有拆分时，退回前面最近的一列', async () => {
    const { splitColumns, closeSplit, result } = setup({
      items: [createItem('a'), createItem('b')],
      columns: [{ key: 'a', width: 300 }],
    });
    const { activeTabName } = result.value;

    splitColumns.value = [
      { key: 'a', width: 300 },
      { key: 'b', width: 320 },
    ];
    await nextTick();

    expect(closeSplit).toHaveBeenCalledWith('a');
    expect(activeTabName.value).toBe('A');
    expect(uiState.hideSlideBar).not.toBe(true);
  });

  test('拆分前没有任何拆分列时，把刚拆出的列退回 tab', async () => {
    const { splitColumns, closeSplit, result } = setup({
      items: [createItem('a')],
      initialTabName: 'A',
    });
    const { activeTabName } = result.value;

    splitColumns.value = [{ key: 'a', width: 300 }];
    await nextTick();

    expect(closeSplit).toHaveBeenCalledWith('a');
    expect(splitColumns.value).toEqual([]);
    expect(activeTabName.value).toBe('A');
  });

  test('关闭浮窗/拆分列后面板回到侧栏时选中对应 tab', async () => {
    const { showingBoxKeys, result } = setup({
      items: [createItem('a'), createItem('b')],
      showing: ['b'],
    });
    const { activeTabName } = result.value;

    showingBoxKeys.value = [];
    await nextTick();

    expect(activeTabName.value).toBe('B');
  });

  test('当前激活 tab 未被移出时保持不变', async () => {
    const { showingBoxKeys, result } = setup({
      items: [createItem('a'), createItem('b'), createItem('c')],
      initialTabName: 'C',
    });
    const { activeTabName } = result.value;

    showingBoxKeys.value = ['a'];
    await nextTick();

    expect(activeTabName.value).toBe('C');
  });

  test('激活 tab 被移出时切换到下一个留在侧栏的 tab', async () => {
    const { showingBoxKeys, result } = setup({
      items: [createItem('a'), createItem('b')],
      showing: ['a'],
      initialTabName: 'A',
    });
    const { activeTabName } = result.value;

    showingBoxKeys.value = ['a', 'b'];
    await nextTick();

    // b 也被移出，无拆分列可退回，最终隐藏左栏
    expect(activeTabName.value).toBe('');
    expect(uiState.hideSlideBar).toBe(true);
  });

  test('tab 无 text 时以 key 作为激活名', async () => {
    const { showingBoxKeys, result } = setup({
      items: [createItem('a', '')],
      showing: ['a'],
      initialTabName: '',
    });
    const { activeTabName } = result.value;

    expect(activeTabName.value).toBe('');

    showingBoxKeys.value = [];
    await nextTick();
    expect(activeTabName.value).toBe('a');
  });
});
