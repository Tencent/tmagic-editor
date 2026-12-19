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
import { JsEngine } from '@tmagic/schema';
import { isNumber } from '@tmagic/utils';

export const style2Obj = (style: string) => {
  if (typeof style !== 'string') {
    return style;
  }

  const obj: Record<string, any> = {};
  const addDeclaration = (element: string) => {
    if (!element) {
      return;
    }

    const items = element.split(':');

    let key = items.shift();
    let value = items.join(':');

    if (!key) return;

    key = key.replace(/^\s*/, '').replace(/\s*$/, '');
    value = value.replace(/^\s*/, '').replace(/\s*$/, '');

    if (!key.startsWith('--')) {
      key = key
        .split('-')
        .map((v, i) => (i > 0 ? `${v[0].toUpperCase()}${v.substr(1)}` : v))
        .join('');
    }

    obj[key] = value;
  };

  // 只有引号和函数括号外的分号才分隔声明，例如 url(data:image/png;base64,...)。
  let start = 0;
  let quote = '';
  let depth = 0;
  for (let i = 0; i < style.length; i += 1) {
    const char = style[i];
    if (char === '\\') {
      i += 1;
    } else if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '(') {
      depth += 1;
    } else if (char === ')' && depth > 0) {
      depth -= 1;
    } else if (char === ';' && depth === 0) {
      addDeclaration(style.slice(start, i));
      start = i + 1;
    }
  }
  addDeclaration(style.slice(start));
  return obj;
};

export const fillBackgroundImage = (value: string) => {
  const cssImage = /^(?:none(?:\s*,|$)|(?:url|image-set|(?:repeating-)?(?:linear|radial|conic)-gradient)\()/i;
  if (value && !cssImage.test(value.trim())) {
    return `url("${value}")`;
  }
  return value;
};

export const getTransform = (value: Record<string, string> | string, jsEngine: JsEngine) => {
  const isHippy = jsEngine === 'hippy';

  if (!value) return isHippy ? [] : '';

  if (typeof value === 'string') {
    if (!isHippy) return value;

    // Hippy 不支持 css transform 字符串，需要将 "rotate(90deg) scale(1.5)" 解析成 [{ rotate: '90deg' }, { scale: '1.5' }]
    const transformArr: Record<string, string>[] = [];
    value.replace(/(\w+)\(([^)]+)\)/g, (_, key, val) => {
      transformArr.push({ [key]: val.trim() });
      return '';
    });
    return transformArr;
  }

  const transform = Object.entries(value).map(([transformKey, transformValue]) => {
    if (!transformValue.trim()) return '';
    if (transformKey === 'rotate' && isNumber(transformValue)) {
      transformValue = `${transformValue}deg`;
    }

    return isHippy ? { [transformKey]: transformValue } : `${transformKey}(${transformValue})`;
  });

  if (isHippy) {
    return transform.filter((entry) => entry !== '');
  }
  const values = transform.join(' ');
  return values.trim();
};

/**
 * 将dsl中的style配置转换成css，主要是将数值转成rem为单位的样式值，例如100将被转换成1rem
 * @param style Object
 * @returns Object
 */
export const transformStyle = (style: Record<string, any> | string, jsEngine: JsEngine) => {
  if (!style) {
    return {};
  }

  let styleObj: Record<string, any> = {};
  const results: Record<string, any> = {};

  if (typeof style === 'string') {
    styleObj = style2Obj(style);
  } else {
    styleObj = { ...style };
  }

  const isHippy = jsEngine === 'hippy';

  const whiteList = ['zIndex', 'opacity', 'fontWeight'];
  Object.entries(styleObj).forEach(([key, value]) => {
    if (key === 'scale' && !results.transform && isHippy) {
      results.transform = [{ scale: value }];
    } else if (key === 'backgroundImage' && !isHippy) {
      value && (results[key] = fillBackgroundImage(value));
    } else if (key === 'transform') {
      const transform = getTransform(value, jsEngine);
      if (transform) {
        results[key] = transform;
      }
    } else if (!key.startsWith('--') && !whiteList.includes(key) && value && /^[-]?[0-9]*[.]?[0-9]*$/.test(value)) {
      results[key] = isHippy ? value : `${value / 100}rem`;
    } else {
      results[key] = value;
    }
  });

  return results;
};

export const COMMON_EVENT_PREFIX = 'magic:common:events:';
export const COMMON_METHOD_PREFIX = 'magic:common:actions:';

// #region EventOption
export interface EventOption {
  label: string;
  value: string;
}
// #endregion EventOption
