/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, reactive } from 'vue';
import { mount } from '@vue/test-utils';

import { useSideBarSplit } from '@editor/hooks/use-side-bar-split';
import {
  DEFAULT_SPLIT_COLUMN_WIDTH,
  MIN_CENTER_COLUMN_WIDTH,
  MIN_LEFT_COLUMN_WIDTH,
  MIN_RIGHT_COLUMN_WIDTH,
  MIN_SPLIT_COLUMN_WIDTH,
  SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY,
} from '@editor/utils/const';

const uiState: Record<string, any> = reactive({ sideBarSplitColumns: [] });
const uiService = {
  get: vi.fn((name: string) => uiState[name]),
  set: vi.fn((name: string, value: any) => {
    uiState[name] = value;
  }),
};
const storageService = {
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
};

// 三列最小宽度之和 + 足够拆两列的余量
const FRAMEWORK_WIDTH = MIN_LEFT_COLUMN_WIDTH + MIN_CENTER_COLUMN_WIDTH + MIN_RIGHT_COLUMN_WIDTH + 1000;

const setup = () => {
  let captured: any;
  const comp = defineComponent({
    setup() {
      captured = useSideBarSplit();
      return () => h('div');
    },
  });
  const wrapper = mount(comp, {
    global: {
      provide: {
        services: { uiService, storageService },
      },
    },
  });
  return { wrapper, ...captured } as any;
};

describe('useSideBarSplit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    uiState.sideBarSplitColumns = [];
    uiState.frameworkRect = { width: FRAMEWORK_WIDTH };
    uiState.minLeftColumnWidth = MIN_LEFT_COLUMN_WIDTH;
    uiState.minCenterColumnWidth = MIN_CENTER_COLUMN_WIDTH;
    uiState.minRightColumnWidth = MIN_RIGHT_COLUMN_WIDTH;
    uiState.hideSlideBar = false;
    uiState.hidePropsPanel = false;
  });

  test('split 追加拆分列并持久化', () => {
    const { columns, split } = setup();

    split('layer');

    expect(columns.value).toEqual([{ key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH }]);
    expect(uiService.set).toHaveBeenCalledWith('sideBarSplitColumns', [
      { key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH },
    ]);
    expect(storageService.setItem).toHaveBeenCalledWith(
      SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY,
      [{ key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH }],
      { protocol: 'json' },
    );
  });

  test('重复 split 同一个面板不会追加', () => {
    const { split } = setup();

    split('layer');
    split('layer');

    expect(uiState.sideBarSplitColumns).toEqual([{ key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH }]);
  });

  test('close 移除指定拆分列', () => {
    uiState.sideBarSplitColumns = [
      { key: 'layer', width: 300 },
      { key: 'code-block', width: 320 },
    ];
    const { close } = setup();

    close('layer');

    expect(uiState.sideBarSplitColumns).toEqual([{ key: 'code-block', width: 320 }]);
  });

  test('setColumns 直接覆盖拆分列', () => {
    const { setColumns } = setup();

    setColumns([{ key: 'data-source', width: 400 }]);

    expect(uiState.sideBarSplitColumns).toEqual([{ key: 'data-source', width: 400 }]);
    expect(storageService.setItem).toHaveBeenCalled();
  });

  test('总宽上限为容器宽度扣掉三列最小宽度', () => {
    const { maxTotalWidth } = setup();

    expect(maxTotalWidth.value).toBe(1000);
  });

  test('左栏或右栏隐藏时上限相应放宽', () => {
    uiState.hideSlideBar = true;
    const { maxTotalWidth: withoutLeft } = setup();
    expect(withoutLeft.value).toBe(1000 + MIN_LEFT_COLUMN_WIDTH);

    uiState.hideSlideBar = false;
    uiState.hidePropsPanel = true;
    const { maxTotalWidth: withoutRight } = setup();
    expect(withoutRight.value).toBe(1000 + MIN_RIGHT_COLUMN_WIDTH);
  });

  test('剩余空间不足一列最小宽度时不再拆分', () => {
    // 上限 1000，已有 800，剩余 200 < MIN_SPLIT_COLUMN_WIDTH
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 800 }];
    const { canSplit, remainWidth, split } = setup();

    expect(remainWidth.value).toBe(200);
    expect(remainWidth.value).toBeLessThan(MIN_SPLIT_COLUMN_WIDTH);
    expect(canSplit('code-block')).toBe(false);
    split('code-block');
    expect(uiState.sideBarSplitColumns).toEqual([{ key: 'layer', width: 800 }]);
  });

  test('剩余空间不足默认宽度时按剩余空间给宽度', () => {
    // 上限 1000，已有 700，剩余 300 < DEFAULT_SPLIT_COLUMN_WIDTH
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 700 }];
    const { split } = setup();

    split('code-block');

    expect(uiState.sideBarSplitColumns).toEqual([
      { key: 'layer', width: 700 },
      { key: 'code-block', width: 300 },
    ]);
  });

  test('已拆分过的面板不可重复拆分', () => {
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];
    const { canSplit } = setup();

    expect(canSplit('layer')).toBe(false);
    expect(canSplit('code-block')).toBe(true);
  });

  test('容器过窄时上限为 0，不可拆分', () => {
    uiState.frameworkRect = { width: 100 };
    const { maxTotalWidth, canSplit } = setup();

    expect(maxTotalWidth.value).toBe(0);
    expect(canSplit('layer')).toBe(false);
  });
});
