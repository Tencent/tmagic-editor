/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
/**
 * 回归用例：fillConfig 不能就地改写共享的 advancedTabConfig
 *
 * 问题现象：先以 disabledCodeBlock=true 调用 fillConfig 后，模块级共享的 advancedTabConfig.items
 * 被永久滤掉 code-select 项；之后不带该选项调用也会丢失 created/mounted/display 配置，
 * 同时让依赖 advancedTabConfig 的用例遍历到空数组而假绿。
 */
import { describe, expect, test } from 'vitest';

import { advancedTabConfig, fillConfig } from '@editor/utils/props';

describe('fillConfig 共享配置回归', () => {
  test('disabledCodeBlock=true 后 code-select 项仍然保留在共享配置与后续结果中', () => {
    const disabledResult = fillConfig([], { disabledCodeBlock: true }) as any;
    const disabledAdvanced = disabledResult[0].items.find((i: any) => i.title === '高级');
    expect(disabledAdvanced.items).not.toHaveLength(0);
    expect(disabledAdvanced.items.every((i: any) => i.type !== 'code-select')).toBe(true);

    expect((advancedTabConfig.items as any[]).some((i) => i.type === 'code-select')).toBe(true);

    const defaultResult = fillConfig([]) as any;
    const defaultAdvanced = defaultResult[0].items.find((i: any) => i.title === '高级');
    expect(defaultAdvanced.items.some((i: any) => i.type === 'code-select')).toBe(true);
  });
});
