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
/**
 * @fileoverview `@tmagic/editor/browser`：不经过编辑器主入口的浏览器适配工具。
 *
 * 宿主在编辑器启动前自建 SDK 实例（注入全局接管单例）时，需要复用同一套浏览器适配器；
 * 从主入口导入会提前求值 `services/sdk-instance`，从 dist 深路径导入又缺少声明文件，
 * 因此收拢为独立子入口。
 *
 * @module @tmagic/editor/browser
 */

export { createBrowserSdk, createBrowserSdkOptions } from './utils/browser-sdk';
export { getEditorConfig, isGlobalFlat, setEditorConfig } from './utils/config';
export { CollectWorkerClient } from './utils/dep/collect-worker-client';
export { idbDelete, idbGet, idbSet, isIndexedDBSupported, openIndexedDB } from './utils/indexed-db';
export { copyTextToClipboard, fillConfig, notifyByDesign } from './utils/props';
