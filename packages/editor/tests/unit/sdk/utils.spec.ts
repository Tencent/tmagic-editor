/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
/**
 * sdk 子入口导出的纯工具必须能在裸 Node 下加载（不引 Vue 组件 / stage / DOM）。
 * 宿主由此可只用 `@tmagic/editor/sdk`，无需 dist 深路径。
 */
import { describe, expect, test } from 'vitest';

import {
  createDslSdk,
  displayTabConfig,
  generatePageName,
  getPageList,
  getPageNameList,
  isFixed,
  serializeConfig,
} from '@tmagic/editor/sdk';

describe('@tmagic/editor/sdk 纯工具导出', () => {
  test('DOM-free：node 环境下可直接求值', () => {
    expect(typeof globalThis.document).toBe('undefined');
    expect(typeof createDslSdk).toBe('function');
    expect(typeof serializeConfig).toBe('function');
    expect(typeof generatePageName).toBe('function');
    expect(typeof isFixed).toBe('function');
    expect(displayTabConfig).toBeTruthy();
  });

  test('serializeConfig 保留函数字段', () => {
    const text = serializeConfig({ display: () => true, id: 1 });
    expect(text).toContain('() => true');
    expect(text).toContain('id: 1');
  });

  test('页面命名 / 定位工具行为正确', () => {
    const page = { id: 'p', type: 'page', name: 'index' };
    expect(getPageList({ id: 'app', type: 'app', items: [page] } as any)).toEqual([page]);
    expect(getPageNameList([page] as any)).toEqual(['index']);
    expect(generatePageName([], 'page')).toBe('page_index');
    expect(isFixed({ position: 'fixed' })).toBe(true);
    expect(isFixed({ position: 'absolute' })).toBe(false);
  });
});
