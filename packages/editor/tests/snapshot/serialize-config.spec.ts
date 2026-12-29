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
 * `serializeConfig` 产出的配置文本黄金文件。
 *
 * 这段文本会被写进代码编辑器 / 保存到产物里，去 key 引号的正则改错了不会报错，
 * 只会静默产出坏配置，因此用黄金文件锁住完整输出。
 */

// @vitest-environment node
import { describe, expect, test } from 'vitest';

import { serializeConfig } from '@tmagic/editor/sdk';

describe('serializeConfig 黄金文件', () => {
  test('函数 / 正则 / 嵌套结构与字符串值内的 "key": 形态', async () => {
    const config = {
      name: 'demo',
      // 字符串值里的 "xxx": 不应被去引号的正则误伤
      text: 'say "hello": ok',
      display: (ctx: { type?: string }) => ctx?.type === 'text',
      pattern: /^a"b":/,
      nested: { 'a-b': 1, list: [1, 'two', null] },
      skipped: undefined,
    };

    await expect(serializeConfig(config)).toMatchFileSnapshot('./__golden__/serialize-config.txt');
  });
});
