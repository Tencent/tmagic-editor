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

/**
 * @fileoverview `@tmagic/editor/sdk-instance`：编辑器浏览器端 SDK 单例本体。
 *
 * 主入口只导出 `editorService` 等各个 service，拿不到 `sdk` 对象本身（`getDsl` / `setDsl` /
 * `serializeHistory` / `ctx` 都在对象上）。宿主要复用编辑器自带实例做 DSL 操作时需要整个对象，
 * 从 dist 深路径导入缺少声明文件，因此收拢为独立子入口。
 *
 * 与主入口共享同一个 `services/sdk-instance` 模块：在 ESM 产物下（`exports.import`，bundler 与
 * Node ESM），无论宿主先求值本子入口还是主入口，拿到的都是同一份实例，不存在「抢先注入全局
 * 实例」的顺序要求。
 *
 * 注意 UMD/CJS 产物（`exports.require`）各自独立打包，主入口与 `sdk-instance` 的 UMD 会各带
 * 一份实例；同时 `require` 两者会得到两个互不相通的 `sdk`，需要共享实例时请使用 ESM 导入。
 *
 * @module @tmagic/editor/sdk-instance
 */

export { default as sdk } from './services/sdk-instance';
export { default } from './services/sdk-instance';
