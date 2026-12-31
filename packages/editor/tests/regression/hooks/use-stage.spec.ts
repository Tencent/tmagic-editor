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

import { useStage } from '@editor/hooks/use-stage';
import { editorService } from '@editor/services/sdk-instance';

const { handlers } = vi.hoisted(() => {
  const handlers: Record<string, (_ev: any) => void> = {};
  return { handlers };
});

vi.mock('@tmagic/stage', () => ({
  default: class {
    public on(name: string, handler: (_ev: any) => void) {
      handlers[name] = handler;
    }
  },
  GuidesType: { HORIZONTAL: 'horizontal', VERTICAL: 'vertical' },
}));

const elOf = (id: number) => {
  const el = document.createElement('div');
  el.dataset.tmagicId = `${id}`;
  return el;
};

afterEach(() => {
  editorService.resetState();
});

// 画布上的 id 取自 DOM 属性，总是字符串。拖动 id 为数字的组件后，DSL 中的 6 被改成 '6'，
// 按原 id 记录的节点状态随之失配，该组件在组件树中消失。
describe('画布更新保留节点原有 id 的类型', () => {
  test('拖动数字 id 的节点，只改样式不改 id', async () => {
    editorService.set('root', {
      id: 'app',
      type: 'app',
      items: [
        {
          id: 1,
          type: 'page',
          items: [
            { id: 6, type: 'text', style: { left: 1 } },
            { id: 8, type: 'text', style: { left: 2 } },
          ],
        },
      ],
    } as any);
    await editorService.select(6);
    useStage({} as any);

    handlers.update({
      data: [
        { el: elOf(6), style: { left: 5 } },
        { el: elOf(8), style: { left: 7 } },
      ],
      parentEl: null,
    });

    await vi.waitFor(() =>
      expect(editorService.get('root')?.items[0].items).toEqual([
        { id: 6, type: 'text', style: { left: 5 } },
        { id: 8, type: 'text', style: { left: 7 } },
      ]),
    );
    expect(editorService.get('nodes').map((node) => node.id)).toEqual([6]);
  });
});
