/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test } from 'vitest';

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

  test('与主入口导出的是同一份实例', async () => {
    const mainEntry = await import('../../src/index');

    expect(mainEntry.editorService).toBe(sdk.editor);
    expect(mainEntry.propsService).toBe(sdk.props);
    expect(mainEntry.historyService).toBe(sdk.history);
  });
});
