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
 */
import type { FormConfig } from '../schema';

/**
 * 深拷贝配置值，保留函数（display / onTabClick 等回调）引用，避免破坏配置中的回调。
 */
const cloneConfigValue = (value: any): any => {
  if (Array.isArray(value)) {
    return value.map(cloneConfigValue);
  }
  if (value && typeof value === 'object') {
    return Object.keys(value).reduce<Record<string, any>>((acc, key) => {
      acc[key] = cloneConfigValue(value[key]);
      return acc;
    }, {});
  }
  return value;
};

/**
 * 深度遍历配置，去掉所有 type 为 'tab' 的容器中各标签页（items）的 lazy 配置。
 */
const removeTabItemsLazy = (node: any): void => {
  if (Array.isArray(node)) {
    node.forEach(removeTabItemsLazy);
    return;
  }
  if (!node || typeof node !== 'object') return;

  if (node.type === 'tab' && Array.isArray(node.items)) {
    node.items.forEach((pane: any) => {
      if (pane && typeof pane === 'object') {
        delete pane.lazy;
      }
    });
  }

  Object.keys(node).forEach((key) => {
    removeTabItemsLazy(node[key]);
  });
};

/**
 * 返回一份去除了 tab 标签页 lazy 的配置副本。
 *
 * tab 容器开启 lazy 时，非激活标签页的内容不会渲染，导致 validateForm 静默挂载后
 * 无法校验到这些标签页内的字段。校验场景需要一次性渲染全部字段，故在此统一去除 lazy。
 * 处理基于深拷贝，不会污染调用方传入的原始 config。
 */
export const stripTabItemsLazy = (config: FormConfig): FormConfig => {
  const cloned = cloneConfigValue(config);
  removeTabItemsLazy(cloned);
  return cloned;
};
