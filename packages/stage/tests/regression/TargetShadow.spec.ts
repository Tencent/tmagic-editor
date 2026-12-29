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
import { afterEach, describe, expect, test } from 'vitest';

import { setIdToEl } from '@tmagic/core';

import TargetShadow from '../../src/TargetShadow';

const createTarget = (id: string) => {
  const el = globalThis.document.createElement('div');
  el.style.cssText = 'position:absolute;left:10px;top:20px;width:50px;height:40px;';
  setIdToEl()(el, id);
  return el;
};

const flushMutationObservers = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * 缺陷回归：多选 shadow 列表缩容时用了 slice(targetGroup.length - 1)，把仍保留的
 * shadow 也 remove 掉，随后再重新 append，导致保留节点被 detach/重挂。
 * 修复 commit: cc8d8a61 fix(stage): remove only obsolete selection shadows when a group shrinks
 */
afterEach(() => {
  globalThis.document.body.innerHTML = '';
});

describe('TargetShadow updateGroup 缩容只移除过期条目', () => {
  test('保留项的 DOM 节点不被移除或重挂', async () => {
    const container = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(container);
    const shadow = new TargetShadow({ container });

    const [first, second, third] = shadow.updateGroup([createTarget('a'), createTarget('b'), createTarget('c')]);
    expect(Array.from(container.children)).toEqual([first, second, third]);

    const mutations: MutationRecord[] = [];
    const observer = new MutationObserver((records) => {
      mutations.push(...records);
    });
    observer.observe(container, { childList: true });

    shadow.updateGroup([createTarget('a'), createTarget('b')]);
    await flushMutationObservers();
    observer.disconnect();

    const removed = mutations.flatMap((record) => Array.from(record.removedNodes));
    const added = mutations.flatMap((record) => Array.from(record.addedNodes));

    expect(Array.from(container.children)).toEqual([first, second]);
    expect(removed).toEqual([third]);
    expect(added).toEqual([]);
    expect(first.isConnected).toBe(true);
    expect(second.isConnected).toBe(true);

    shadow.destroy();
  });
});
