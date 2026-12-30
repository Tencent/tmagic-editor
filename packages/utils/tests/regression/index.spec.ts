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

import { compiledCond, getUrlParam, setUrlParam } from '../../src';

// issue #684: getUrlParam/setUrlParam 把参数名直接拼进 RegExp，
// 特殊字符参数名会被当正则（`a.b` 误改 `axb`，`a(` 直接抛 SyntaxError）；
// getUrlParam 用 split('=') 取值，base64 的多余 `=` 被截断。
// 修复 commit: 5d14c4b2
describe('url 参数名与值不被破坏 (5d14c4b2)', () => {
  test('setUrlParam 参数名按字面匹配，不误改相似参数', () => {
    expect(setUrlParam('a.b', '2', 'https://x.com/p?a.b=1&axb=0')).toBe('https://x.com/p?a.b=2&axb=0');
  });

  test('setUrlParam 参数名包含正则元字符时不抛错', () => {
    expect(() => setUrlParam('a(', '2', 'https://x.com/p?a(=1')).not.toThrow();
    expect(setUrlParam('a(', '2', 'https://x.com/p?a(=1')).toBe('https://x.com/p?a(=2');
  });

  test('getUrlParam 保留 base64 值中第二个等号之后的字符', () => {
    expect(getUrlParam('token', 'https://x.com/p?token=YWJjZA==')).toBe('YWJjZA==');
  });
});

// 8673af6c: compiledCond 的 include 在字段值不是容器（null/undefined/0/{}）时
// 直接返回了 undefined，而不是布尔 false。
// 修复 commit: 8673af6c
describe('compiledCond 成员判断对非容器值返回布尔值 (8673af6c)', () => {
  test.each([
    ['undefined', undefined],
    ['0', 0],
    ['{}', {}],
  ])('fieldValue 为 %s 时 include 返回 false，not_include 返回 true', (_name, fieldValue) => {
    expect(compiledCond('include', fieldValue, 'label')).toBe(false);
    expect(compiledCond('not_include', fieldValue, 'label')).toBe(true);
  });
});

describe('setUrlParam 处理重复参数', () => {
  test('更新重复参数后能读到新值，其他参数和 hash 保留原文', () => {
    const url = '/editor?flag&page=1&token=YWJjZA==&page=2&Page=3#preview';
    const updated = setUrlParam('page', 'a&b', url);

    expect(getUrlParam('page', updated)).toBe('a&b');
    expect(updated).toBe('/editor?flag&page=a%26b&token=YWJjZA==&Page=3#preview');
  });

  test('清空参数时删除全部同名项，包括无值参数', () => {
    expect(setUrlParam('page', '', '/editor?page&page=2#preview')).toBe('/editor#preview');
  });
});
