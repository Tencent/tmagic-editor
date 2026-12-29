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

import { fillBackgroundImage, transformStyle } from '../../src/utils';

// 0553e9c3: fillBackgroundImage 只按小写前缀排除 url / linear-gradient，
// 其它合法 background-image 值（大小写不同的渐变、image-set、none 列表等）
// 会被误套 url(...)；同时 url-xxx / linear-gradientxxx 这类非函数值被误判为合法。
// 修复 commit: 0553e9c3
describe('fillBackgroundImage 保留渐变、image-set 与 none 值 (0553e9c3)', () => {
  test.each([
    ' RADIAL-GRADIENT(circle, red, blue) ',
    'IMAGE-SET(url(a.png) 1x, url(b.png) 2x)',
    'repeating-radial-gradient(red, blue)',
    'CONIC-GRADIENT(red, blue)',
    'none, url(a.png)',
    ' none ',
  ])('合法值 %s 原样保留', (value) => {
    expect(fillBackgroundImage(value)).toBe(value);
    expect(transformStyle({ backgroundImage: value }, 'browser')).toEqual({ backgroundImage: value });
  });

  test.each(['url-image.png', 'linear-gradient2.png', 'nonexistent.png'])(
    '形似 CSS 图片函数但非法的值 %s 仍补全 url()',
    (value) => {
      expect(fillBackgroundImage(value)).toBe(`url("${value}")`);
      expect(transformStyle({ backgroundImage: value }, 'browser')).toEqual({
        backgroundImage: `url("${value}")`,
      });
    },
  );
});
