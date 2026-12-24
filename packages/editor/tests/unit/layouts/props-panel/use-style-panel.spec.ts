/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { nextTick, reactive, ref } from 'vue';

import { useStylePanel } from '@editor/layouts/props-panel/use-style-panel';
import { MIN_CENTER_COLUMN_WIDTH, MIN_RIGHT_COLUMN_WIDTH } from '@editor/utils/const';

const mkServices = (storageInit?: any) => {
  const uiState: Record<string, any> = reactive({
    frameworkRect: { width: 1280 },
    showStylePanel: true,
    columnWidth: { right: 400, center: 800, left: 200 },
    minCenterColumnWidth: MIN_CENTER_COLUMN_WIDTH,
    minRightColumnWidth: MIN_RIGHT_COLUMN_WIDTH,
    hidePropsPanel: false,
  });
  const uiService = {
    get: vi.fn((k: string) => uiState[k]),
    set: vi.fn((k: string, v: any) => {
      uiState[k] = v;
    }),
  };
  const storageService = {
    getItem: vi.fn(() => storageInit),
    setItem: vi.fn(),
  };
  return { uiService, storageService, uiState };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useStylePanel', () => {
  test('storage 中 showStylePanel 为 boolean 时同步 ui', () => {
    const { uiService, storageService } = mkServices(false);
    useStylePanel({ uiService, storageService } as any, ref(300));
    expect(uiService.set).toHaveBeenCalledWith('showStylePanel', false);
  });

  test('frameworkRect.width >= 1280 时 toggleButton=true', () => {
    const { uiService, storageService } = mkServices();
    const { showStylePanelToggleButton, showStylePanel } = useStylePanel(
      { uiService, storageService } as any,
      ref(300),
    );
    expect(showStylePanelToggleButton.value).toBe(true);
    expect(showStylePanel.value).toBe(true);
  });

  test('frameworkRect.width < 1280 时 toggleButton=false 并 showStylePanel=false', () => {
    const { uiService, storageService, uiState } = mkServices();
    uiState.frameworkRect = { width: 800 };
    const { showStylePanelToggleButton, showStylePanel } = useStylePanel(
      { uiService, storageService } as any,
      ref(300),
    );
    expect(showStylePanelToggleButton.value).toBe(false);
    expect(showStylePanel.value).toBe(false);
  });

  test('toggleStylePanel(true) 增加 right/减少 center', () => {
    const { uiService, storageService, uiState } = mkServices();
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, ref(100));
    toggleStylePanel(true);
    expect(uiService.set).toHaveBeenCalledWith('showStylePanel', true);
    expect(uiState.columnWidth.right).toBe(500);
    expect(uiState.columnWidth.center).toBe(700);
    expect(storageService.setItem).toHaveBeenCalled();
  });

  test('toggleStylePanel(false) 减少 right/增加 center', () => {
    const { uiService, storageService, uiState } = mkServices();
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, ref(100));
    toggleStylePanel(false);
    expect(uiState.columnWidth.right).toBe(300);
    expect(uiState.columnWidth.center).toBe(900);
  });

  test('toggleStylePanel(true) 中心列不足时收缩 right 并更新 panel 宽度', () => {
    const { uiService, storageService, uiState } = mkServices();
    uiState.columnWidth = { right: 400, center: 50, left: 200 };
    const w = ref(100);
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, w);
    toggleStylePanel(true);
    expect(uiState.columnWidth.center).toBe(400);
    expect(w.value).toBeGreaterThan(0);
  });

  test('展开样式面板时右栏最多借到自身最小宽度，不产生负宽度', () => {
    const { uiService, storageService, uiState } = mkServices();
    // right 300 / center 50 / 样式面板 300：旧算法会算出 right = 600 + (-250) - 400 = -50
    uiState.columnWidth = { right: 300, center: 50, left: 200 };
    const w = ref(300);
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, w);
    toggleStylePanel(true);

    expect(uiState.columnWidth.center).toBe(MIN_CENTER_COLUMN_WIDTH);
    expect(uiState.columnWidth.right).toBe(MIN_RIGHT_COLUMN_WIDTH);
    expect(w.value).toBeGreaterThan(0);
  });

  test('收起样式面板时右栏借不到就不压，不产生负宽度', () => {
    const { uiService, storageService, uiState } = mkServices();
    // right 已低于 minRight，无宽度可借；旧算法会算出 right = 250 - 300 = -50
    uiState.columnWidth = { right: 250, center: 800, left: 200 };
    const w = ref(300);
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, w);
    toggleStylePanel(false);

    expect(uiState.columnWidth.right).toBe(250);
    expect(uiState.columnWidth.center).toBe(800);
  });

  test('两栏都借不到时不再压缩任何列，总宽超出由根节点 min-width 兜底', () => {
    const { uiService, storageService, uiState } = mkServices();
    uiState.columnWidth = { right: 300, center: 100, left: 200 };
    const w = ref(400);
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, w);
    toggleStylePanel(true);

    // 两栏都停在各自最小宽度，right + center 超出原总和，由 min-width 出滚动条
    expect(uiState.columnWidth.center).toBe(MIN_CENTER_COLUMN_WIDTH);
    expect(uiState.columnWidth.right).toBe(MIN_RIGHT_COLUMN_WIDTH);
  });

  test('右栏隐藏时 frameworkRect 变化不改宽度、缓存与样式面板开关', async () => {
    const { uiService, storageService, uiState } = mkServices();
    uiState.hidePropsPanel = true;
    useStylePanel({ uiService, storageService } as any, ref(300));
    uiService.set.mockClear();
    storageService.setItem.mockClear();

    uiState.frameworkRect = { width: 1500 };
    await nextTick();

    expect(uiState.columnWidth.right).toBe(400);
    expect(uiState.showStylePanel).toBe(true);
    expect(storageService.setItem).not.toHaveBeenCalled();
    expect(uiService.set).not.toHaveBeenCalledWith('showStylePanel', false);
  });

  test('右栏隐藏时 toggleStylePanel 不改动状态', () => {
    const { uiService, storageService, uiState } = mkServices();
    uiState.hidePropsPanel = true;
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, ref(300));
    uiService.set.mockClear();
    storageService.setItem.mockClear();

    toggleStylePanel(false);
    expect(uiState.columnWidth.right).toBe(400);
    expect(uiState.showStylePanel).toBe(true);
    expect(storageService.setItem).not.toHaveBeenCalled();
  });

  test('frameworkRect 变化时若 right 不足则收起 stylePanel', async () => {
    const { uiService, storageService, uiState } = mkServices();
    uiState.columnWidth = { right: 50, center: 1000, left: 200 };
    const w = ref(100);
    useStylePanel({ uiService, storageService } as any, w);
    uiService.set.mockClear();
    storageService.setItem.mockClear();
    uiState.frameworkRect = { width: 1500 };
    await nextTick();
    expect(uiService.set).toHaveBeenCalledWith('showStylePanel', false);
  });

  test('收起后再展开按实际借出宽度归还，反复开关不产生右栏宽度漂移', () => {
    const { uiService, storageService, uiState } = mkServices();
    uiState.columnWidth = { right: 480, center: 455, left: 345 };
    const w = ref(300);
    const { toggleStylePanel } = useStylePanel({ uiService, storageService } as any, w);

    // 受 minRight 限制只能从右栏借出 180
    toggleStylePanel(false);
    expect(uiState.columnWidth).toEqual({ right: 300, center: 635, left: 345 });

    // 已隐藏时重复调用不会覆盖已记录的借出宽度
    toggleStylePanel(false);
    expect(uiState.columnWidth).toEqual({ right: 300, center: 635, left: 345 });

    toggleStylePanel(true);
    expect(uiState.columnWidth).toEqual({ right: 480, center: 455, left: 345 });
    expect(w.value).toBe(300);
  });
});
