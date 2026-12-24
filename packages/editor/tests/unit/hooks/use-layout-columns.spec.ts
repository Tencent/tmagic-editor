/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, reactive } from 'vue';
import { mount } from '@vue/test-utils';

import { useLayoutColumns } from '@editor/hooks/use-layout-columns';
import {
  DEFAULT_LEFT_COLUMN_WIDTH,
  DEFAULT_RIGHT_COLUMN_WIDTH,
  DEFAULT_SPLIT_COLUMN_WIDTH,
  LEFT_COLUMN_WIDTH_STORAGE_KEY,
  RIGHT_COLUMN_WIDTH_STORAGE_KEY,
} from '@editor/utils/const';

const uiState: Record<string, any> = reactive({
  columnWidth: { left: 200, center: 600, right: 200 },
  minLeftColumnWidth: 100,
  minCenterColumnWidth: 300,
  minRightColumnWidth: 100,
  hideSlideBar: false,
  hidePropsPanel: false,
  sideBarSplitColumns: [],
});

const uiService = {
  get: vi.fn((name: string) => uiState[name]),
  set: vi.fn((name: string, value: any) => {
    uiState[name] = value;
  }),
};

const storageService = {
  getItem: vi.fn(() => 0),
  setItem: vi.fn(),
};

const setup = (options?: { hideSidebar?: () => boolean }) => {
  let captured: ReturnType<typeof useLayoutColumns> | undefined;
  const wrapper = mount(
    defineComponent({
      setup() {
        captured = useLayoutColumns(options);
        return () => h('div');
      },
    }),
    {
      global: {
        provide: {
          services: { uiService, storageService },
        },
      },
    },
  );

  return { wrapper, captured: captured! };
};

describe('useLayoutColumns', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageService.getItem.mockImplementation(() => 0);
    uiState.columnWidth = { left: 200, center: 600, right: 200 };
    uiState.hideSlideBar = false;
    uiState.hidePropsPanel = false;
    uiState.sideBarSplitColumns = [];
  });

  test('透传列宽与最小宽度', () => {
    const { captured } = setup();

    expect(captured.columnWidth.value).toEqual({ left: 200, center: 600, right: 200 });
    expect(captured.minLeftColumnWidth.value).toBe(100);
    expect(captured.minCenterColumnWidth.value).toBe(300);
    expect(captured.minRightColumnWidth.value).toBe(100);
    expect(captured.hideLeftColumn.value).toBe(false);
    expect(captured.hideRightColumn.value).toBe(false);
  });

  test('可见性由标志位决定，与列宽无关', () => {
    uiState.hideSlideBar = true;
    uiState.hidePropsPanel = true;
    const { captured } = setup();

    expect(captured.hideLeftColumn.value).toBe(true);
    expect(captured.hideRightColumn.value).toBe(true);
    expect(captured.columnWidth.value).toEqual({ left: 200, center: 600, right: 200 });
  });

  test('columnWidthChange 写入 uiService 与 storage', () => {
    const { captured } = setup();

    captured.columnWidthChange({ left: 100, center: 700, right: 200 });

    expect(uiService.set).toHaveBeenCalledWith('columnWidth', { left: 100, center: 700, right: 200 });
    expect(storageService.setItem).toHaveBeenCalledWith(LEFT_COLUMN_WIDTH_STORAGE_KEY, 100, { protocol: 'number' });
    expect(storageService.setItem).toHaveBeenCalledWith(RIGHT_COLUMN_WIDTH_STORAGE_KEY, 200, { protocol: 'number' });
  });

  test('左栏隐藏时保留原宽度且不持久化', () => {
    uiState.hideSlideBar = true;
    const { captured } = setup();

    captured.columnWidthChange({ left: 0, center: 800, right: 200 });

    expect(uiService.set).toHaveBeenCalledWith('columnWidth', { left: 200, center: 800, right: 200 });
    expect(storageService.setItem).not.toHaveBeenCalledWith(
      LEFT_COLUMN_WIDTH_STORAGE_KEY,
      expect.anything(),
      expect.anything(),
    );
    expect(storageService.setItem).toHaveBeenCalledWith(RIGHT_COLUMN_WIDTH_STORAGE_KEY, 200, { protocol: 'number' });
  });

  test('hideSidebar 时同样保留左栏宽度', () => {
    const { captured } = setup({ hideSidebar: () => true });

    captured.columnWidthChange({ left: 0, center: 800, right: 200 });

    expect(uiService.set).toHaveBeenCalledWith('columnWidth', { left: 200, center: 800, right: 200 });
  });

  test('右栏隐藏时保留原宽度且不持久化', () => {
    uiState.hidePropsPanel = true;
    const { captured } = setup();

    captured.columnWidthChange({ left: 200, center: 800, right: 0 });

    expect(uiService.set).toHaveBeenCalledWith('columnWidth', { left: 200, center: 800, right: 200 });
    expect(storageService.setItem).not.toHaveBeenCalledWith(
      RIGHT_COLUMN_WIDTH_STORAGE_KEY,
      expect.anything(),
      expect.anything(),
    );
  });

  test('拆分列来自 uiService，hideSidebar 时不渲染', () => {
    uiState.sideBarSplitColumns = [{ key: 'layer', width: 300 }];

    const shown = setup();
    expect(shown.captured.splits.value).toEqual([{ key: 'layer', width: 300 }]);

    const hidden = setup({ hideSidebar: () => true });
    expect(hidden.captured.splits.value).toEqual([]);
    expect(hidden.captured.hideLeftColumn.value).toBe(true);
  });

  test('setColumns 写回拆分列', () => {
    const { captured } = setup();

    captured.setColumns([{ key: 'layer', width: 400 }]);

    expect(uiState.sideBarSplitColumns).toEqual([{ key: 'layer', width: 400 }]);
  });

  test('resetColumn 把左右栏恢复成默认宽度并持久化', () => {
    const { captured } = setup();

    captured.resetColumn('left');
    expect(uiService.set).toHaveBeenLastCalledWith('columnWidth', {
      left: DEFAULT_LEFT_COLUMN_WIDTH,
      center: 600,
      right: 200,
    });
    expect(storageService.setItem).toHaveBeenCalledWith(LEFT_COLUMN_WIDTH_STORAGE_KEY, DEFAULT_LEFT_COLUMN_WIDTH, {
      protocol: 'number',
    });

    captured.resetColumn('right');
    expect(uiService.set).toHaveBeenLastCalledWith('columnWidth', {
      left: DEFAULT_LEFT_COLUMN_WIDTH,
      center: 600,
      right: DEFAULT_RIGHT_COLUMN_WIDTH,
    });
    expect(storageService.setItem).toHaveBeenCalledWith(RIGHT_COLUMN_WIDTH_STORAGE_KEY, DEFAULT_RIGHT_COLUMN_WIDTH, {
      protocol: 'number',
    });
  });

  test('resetColumn 把拆分列恢复成默认宽度', () => {
    uiState.sideBarSplitColumns = [
      { key: 'layer', width: 500 },
      { key: 'code-block', width: 300 },
    ];
    const { captured } = setup();

    captured.resetColumn({ splitKey: 'layer' });

    expect(uiState.sideBarSplitColumns).toEqual([
      { key: 'layer', width: DEFAULT_SPLIT_COLUMN_WIDTH },
      { key: 'code-block', width: 300 },
    ]);
  });
});
