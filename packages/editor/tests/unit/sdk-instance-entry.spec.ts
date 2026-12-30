/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test } from 'vitest';

// 主入口会连带求值整套编辑器界面（大量 .vue 与 UI 包），放在模块顶层让它在用例收集期完成；
// 塞进 test 里会把这段加载算进 5s 的 testTimeout，在 coverage 并发下必然偶发超时。
import * as mainEntry from '../../src/index';
import sdkDefault, { sdk } from '../../src/sdk-instance';
import { editorService, propsService } from '../../src/services/sdk-instance';

describe('@tmagic/editor/sdk-instance', () => {
  test('导出编辑器单例本体，default 与具名导出一致', () => {
    expect(sdkDefault).toBe(sdk);
    expect(sdk.editor).toBe(editorService);
    expect(sdk.props).toBe(propsService);
    expect(sdk.getDsl).toBeTypeOf('function');
    expect(sdk.setDsl).toBeTypeOf('function');
    expect(sdk.serializeHistory).toBeTypeOf('function');
    expect(sdk.ctx).toBeTruthy();
  });

  test('与主入口导出的是同一份实例', () => {
    expect(mainEntry.editorService).toBe(sdk.editor);
    expect(mainEntry.propsService).toBe(sdk.props);
    expect(mainEntry.historyService).toBe(sdk.history);
  });
});
