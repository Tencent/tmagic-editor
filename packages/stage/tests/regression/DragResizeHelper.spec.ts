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
import { afterEach, describe, expect, test, vi } from 'vitest';

import { setIdToEl } from '@tmagic/core';

import DragResizeHelper from '../../src/DragResizeHelper';

vi.mock('moveable-helper', () => ({
  default: { create: () => ({ clear: vi.fn() }) },
}));

afterEach(() => {
  globalThis.document.body.innerHTML = '';
});

describe('拖拽框跟随组件尺寸约束', () => {
  test('按组件的盒模型换算边界，切换目标时清除旧约束', () => {
    const container = globalThis.document.createElement('div');
    const target = globalThis.document.createElement('div');
    setIdToEl()(target, 'limited');
    globalThis.document.body.append(container, target);
    const helper = new DragResizeHelper({ container });
    target.style.cssText =
      'box-sizing:border-box;border:2px solid;min-width:80px;max-width:200px;min-height:50px;max-height:130px;';
    helper.updateShadowEl(target);
    const shadow = helper.getShadowEl()!;
    expect(shadow.style.minWidth).toBe('76px');
    expect(shadow.style.maxWidth).toBe('196px');
    expect(shadow.style.minHeight).toBe('46px');
    expect(shadow.style.maxHeight).toBe('126px');

    target.style.cssText = 'box-sizing:content-box;padding:3px 5px;min-width:90px;max-height:140px;';
    helper.updateShadowEl(target);
    expect(shadow.style.minWidth).toBe('100px');
    expect(shadow.style.maxHeight).toBe('146px');
    expect(shadow.style.maxWidth).toBe('');

    const other = globalThis.document.createElement('div');
    setIdToEl()(other, 'responsive');
    other.style.maxWidth = '80%';
    globalThis.document.body.append(other);
    helper.updateShadowEl(other);
    expect(helper.getShadowEl()).toBe(shadow);
    expect(shadow.style.maxWidth).toBe('');
    expect(shadow.style.maxHeight).toBe('');
    helper.destroy();
  });

  test('业务方通过 updateDragEl 设置的边界优先', () => {
    const container = globalThis.document.createElement('div');
    const target = globalThis.document.createElement('div');
    setIdToEl()(target, 'custom');
    globalThis.document.body.append(container, target);
    const helper = new DragResizeHelper({
      container,
      updateDragEl: (el) => {
        el.style.maxWidth = '120px';
      },
    });
    target.style.maxWidth = '200px';
    helper.updateShadowEl(target);
    expect(helper.getShadowEl()!.style.maxWidth).toBe('120px');
    helper.destroy();
  });
});
