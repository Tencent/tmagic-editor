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
 * 编辑器保存出的 DSL 黄金文件。
 *
 * 覆盖「重构没改行为但产物变了」这类回归：unit 用例断言单点行为，这里断言一次
 * 真实编辑旅程之后整份 DSL 的最终形态。
 *
 * 黄金文件变更必须人工 review：确认是预期行为变化才 `pnpm test:snapshot:update`。
 */

// @vitest-environment node
import { describe, expect, test } from 'vitest';

import { createSdk } from '../unit/sdk/helpers';

const golden = (name: string) => `./__golden__/${name}`;

const dump = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

describe('DSL 黄金文件', () => {
  test('编辑旅程（改文案 / 移入容器 / 删除 / 撤销）后保存出的 DSL', async () => {
    const sdk = createSdk();
    await sdk.ready;

    await sdk.editor.update({ id: 'text_1', text: 'updated' } as any);
    await sdk.editor.moveToContainer({ id: 'text_1' } as any, 'container_1');
    await sdk.editor.remove(sdk.editor.getNodeById('button_1')!);
    await sdk.editor.undo();

    await expect(dump(sdk.getDsl())).toMatchFileSnapshot(golden('dsl-journey.json'));
  });

  test('新增节点后的 DSL', async () => {
    const sdk = createSdk();
    await sdk.ready;

    await sdk.editor.add({ type: 'text', text: 'new' } as any);

    // add 生成的节点 id 来自 guid()，每次回放都不同；按首次出现顺序换成稳定 token。
    // 只归一 id，不归一任何其它输出，避免把真实的不稳定行为藏进 normalizer。
    const tokens = new Map<string, string>();
    const stable = dump(sdk.getDsl()).replace(/"id": "([\w-]+)_[0-9a-f]{8}"/g, (matched, type: string) => {
      if (!tokens.has(matched)) {
        tokens.set(matched, `"id": "${type}_#${tokens.size + 1}"`);
      }
      return tokens.get(matched)!;
    });

    await expect(stable).toMatchFileSnapshot(golden('dsl-add.json'));
  });
});
