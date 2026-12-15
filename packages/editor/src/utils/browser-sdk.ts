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
 */
import { createDslSdk, type DslSdk, type SdkOptions } from '@editor/sdk';
import { getEditorConfig } from '@editor/utils/config';
import { CollectWorkerClient } from '@editor/utils/dep/collect-worker-client';
import { idbGet, idbSet } from '@editor/utils/indexed-db';
import { copyTextToClipboard, notifyByDesign } from '@editor/utils/props';

/**
 * 浏览器端 SDK 的默认适配器配置：localStorage / IndexedDB / Worker / 剪贴板 / tMagicMessage。
 *
 * 宿主在编辑器启动前自建 SDK 实例（注入全局接管单例）时直接复用，避免两处配置漂移。
 */
export const createBrowserSdkOptions = (): SdkOptions => ({
  storage: typeof globalThis.localStorage === 'undefined' ? undefined : globalThis.localStorage,
  // 编辑器通过 `setEditorConfig` 注入 parseDSL，需在调用时读取
  parseDSL: (code: string) => getEditorConfig('parseDSL')(code),
  historyPersistence: { get: idbGet, set: idbSet },
  collectWorker: new CollectWorkerClient(),
  copyText: copyTextToClipboard,
  notify: notifyByDesign,
  // 浏览器端校验由属性面板负责；依赖收集由 initService 挂载时连线
  validateMode: 'off',
  autoWiring: false,
});

/**
 * 创建带浏览器默认适配器的 SDK 实例。
 *
 * `options` 与默认配置是浅合并：传入的同名字段整体覆盖默认值，
 * 例如传 `historyPersistence` 会替换掉默认的 `{ get: idbGet, set: idbSet }`，不会逐字段合并。
 */
export const createBrowserSdk = (options: SdkOptions = {}): DslSdk =>
  createDslSdk({ ...createBrowserSdkOptions(), ...options });
