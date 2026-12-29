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
import { describe, expect, test } from 'vitest';

import { sortArray } from '@form/utils/form';

/**
 * 缺陷回归：带 sortKey 重排时先就地改写了输入行对象的 sortKey，导致原数组行被污染。
 * 修复 commit: 02ed3f37 fix(form): preserve input rows when reordering tables
 */
describe('sortArray 带 sortKey 重排不污染输入', () => {
  test('原数组与原行对象的 order 不被改写，返回行是独立对象', () => {
    const data = [
      { id: 1, order: 0 },
      { id: 2, order: 1 },
      { id: 3, order: 2 },
      { id: 4, order: 3 },
    ];

    const result = sortArray(data, 0, 2, 'order');

    expect(result).toEqual([
      { id: 3, order: 3 },
      { id: 1, order: 2 },
      { id: 2, order: 1 },
      { id: 4, order: 0 },
    ]);
    // 输入数组及行对象保持原样
    expect(data.map(({ order }) => order)).toEqual([0, 1, 2, 3]);
    expect(data).toEqual([
      { id: 1, order: 0 },
      { id: 2, order: 1 },
      { id: 3, order: 2 },
      { id: 4, order: 3 },
    ]);
    // 返回行不是输入行引用
    result.forEach((row) => {
      expect(data).not.toContain(row);
    });
  });
});
