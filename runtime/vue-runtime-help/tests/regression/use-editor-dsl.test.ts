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
import { beforeEach, describe, expect, test } from 'vitest';

import type { MApp } from '@tmagic/core';
import Core, { NodeType } from '@tmagic/core';
import type { Runtime } from '@tmagic/stage';

import { useEditorDsl } from '../../src';

/**
 * 缺陷回归：空 DSL（root.items 为空）时没有选中节点，新增 PAGE_FRAGMENT 被
 * `if (!selectedId.value) throw new Error('error')` 拦下，无法创建页面片。
 * 修复 commit: b39ccc0a fix(runtime): allow adding a page when the DSL has no pages (issue #653)
 */
const setupEmptyDsl = () => {
  const app = new Core({});
  let runtime: Runtime = {};

  (window as any).magic = {
    onRuntimeReady: (rt: Runtime) => {
      runtime = rt;
    },
  };

  useEditorDsl(app);

  const dsl = { type: NodeType.ROOT, id: 'app', items: [] } as unknown as MApp;
  runtime.updateRootConfig?.(dsl);

  return { app, runtime, dsl };
};

describe('useEditorDsl 空 DSL 新增页面片（issue #653）', () => {
  beforeEach(() => {
    (window as any).magic = undefined;
  });

  test('空 DSL 时新增 PAGE_FRAGMENT 不抛错并挂到 root', () => {
    const { runtime, dsl } = setupEmptyDsl();

    expect(() =>
      runtime.add?.({
        config: { id: 'f9', type: NodeType.PAGE_FRAGMENT, items: [] } as any,
        parentId: 'app',
        root: dsl,
        index: 0,
      }),
    ).not.toThrow();

    expect(dsl.items.map((item) => item.id)).toEqual(['f9']);
  });

  test('空 DSL 时新增普通节点仍然要求选中节点', () => {
    const { runtime, dsl } = setupEmptyDsl();

    expect(() => runtime.add?.({ config: { id: 'n1', type: 'text' } as any, parentId: 'app', root: dsl })).toThrow();
  });
});
