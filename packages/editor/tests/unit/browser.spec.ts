/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 */
import { describe, expect, test } from 'vitest';

import {
  CollectWorkerClient,
  copyTextToClipboard,
  createBrowserSdk,
  createBrowserSdkOptions,
  fillConfig,
  getEditorConfig,
  idbDelete,
  idbGet,
  idbSet,
  isIndexedDBSupported,
  notifyByDesign,
  openIndexedDB,
  setEditorConfig,
} from '../../src/browser';

describe('@tmagic/editor/browser', () => {
  test('导出浏览器适配器工具与默认 SDK 工厂', () => {
    expect(getEditorConfig).toBeTypeOf('function');
    expect(setEditorConfig).toBeTypeOf('function');
    expect(typeof CollectWorkerClient).toBe('function');
    expect(idbDelete).toBeTypeOf('function');
    expect(idbGet).toBeTypeOf('function');
    expect(idbSet).toBeTypeOf('function');
    expect(isIndexedDBSupported).toBeTypeOf('function');
    expect(openIndexedDB).toBeTypeOf('function');
    expect(copyTextToClipboard).toBeTypeOf('function');
    expect(fillConfig).toBeTypeOf('function');
    expect(notifyByDesign).toBeTypeOf('function');
    expect(createBrowserSdk).toBeTypeOf('function');
    expect(createBrowserSdkOptions).toBeTypeOf('function');
  });

  test('createBrowserSdkOptions / createBrowserSdk 使用同一份浏览器适配器配置', () => {
    const options = createBrowserSdkOptions();
    expect(options.validateMode).toBe('off');
    expect(options.autoWiring).toBe(false);
    expect(options.collectWorker).toBeInstanceOf(CollectWorkerClient);
    expect(options.historyPersistence).toBeTruthy();

    const sdk = createBrowserSdk();
    expect(sdk.ctx.options.validateMode).toBe('off');
    expect(sdk.ctx.options.autoWiring).toBe(false);
    sdk.destroy();
  });
});
