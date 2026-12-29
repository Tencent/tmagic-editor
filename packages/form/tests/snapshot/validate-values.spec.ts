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
 * 无渲染表单校验的黄金文件：一份代表性 config + 值，锁住初始化后的 values、
 * 汇总错误文案与原始错误映射。
 */

// @vitest-environment node
import { afterEach, describe, expect, test } from 'vitest';

import { builtInFields, clearFields, registerBuiltInFields, validateValues } from '@form/headless';

const config = [
  { type: 'text', name: 'name', text: '名称', rules: [{ required: true, message: '名称必填' }] },
  {
    type: 'number',
    name: 'count',
    text: '数量',
    rules: [{ type: 'number', min: 1, message: '数量必须大于 0' }],
  },
  {
    type: 'select',
    name: 'mode',
    text: '模式',
    options: [
      { text: 'A', value: 'a' },
      { text: 'B', value: 'b' },
    ],
    rules: [{ required: true, message: '请选择模式' }],
  },
  { type: 'switch', name: 'enabled', text: '启用' },
  {
    type: 'fieldset',
    name: 'extra',
    text: '附加',
    items: [{ type: 'text', name: 'remark', text: '备注', rules: [{ max: 5, message: '备注最多 5 个字' }] }],
  },
] as any;

const dump = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

describe('validateValues 黄金文件', () => {
  afterEach(() => {
    clearFields();
  });

  test('校验不通过', async () => {
    registerBuiltInFields(builtInFields);

    const result = await validateValues({
      config,
      initValues: { name: '', count: 0, mode: '', enabled: true, extra: { remark: '太长的备注文案' } },
    });

    await expect(dump(result)).toMatchFileSnapshot('./__golden__/validate-values-invalid.json');
  });

  test('校验通过', async () => {
    registerBuiltInFields(builtInFields);

    const result = await validateValues({
      config,
      initValues: { name: 'demo', count: 2, mode: 'a', enabled: false, extra: { remark: 'ok' } },
    });

    await expect(dump(result)).toMatchFileSnapshot('./__golden__/validate-values-valid.json');
  });
});
