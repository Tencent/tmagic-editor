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
import { describe, expect, test, vi } from 'vitest';

import { asyncLoadCss, asyncLoadJs } from '../../src/dom';

// 8997c347: asyncLoadCss 的 60s 超时定时器在 load / error 之后没有清理，
// 失败的 link 也不会被移除，导致重试时残留旧节点与悬挂定时器。
// 修复 commit: 8997c347
describe('asyncLoadCss 加载结束后清理超时定时器 (8997c347)', () => {
  test('load 成功后清理定时器且不移除 link', async () => {
    vi.useFakeTimers();
    try {
      const doc = document.implementation.createHTMLDocument();
      const url = 'https://example.test/regression-load.css';
      const load = asyncLoadCss(url, doc);

      doc.querySelector('link')?.dispatchEvent(new Event('load'));
      await expect(load).resolves.toBeUndefined();
      expect(doc.querySelectorAll('link')).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);

      await vi.advanceTimersByTimeAsync(60_000);
      expect(doc.querySelectorAll('link')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('error 后清理定时器并移除 link', async () => {
    vi.useFakeTimers();
    try {
      const doc = document.implementation.createHTMLDocument();
      const url = 'https://example.test/regression-error.css';
      const load = asyncLoadCss(url, doc);
      const rejected = expect(load).rejects.toThrow('加载失败');

      doc.querySelector('link')?.dispatchEvent(new Event('error'));
      await rejected;
      expect(vi.getTimerCount()).toBe(0);
      expect(doc.querySelectorAll('link')).toHaveLength(0);

      await vi.advanceTimersByTimeAsync(60_000);
      expect(doc.querySelectorAll('link')).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

const findScript = (doc: Document, part: string) =>
  Array.from(doc.getElementsByTagName('script')).find((s) => (s.getAttribute('src') || '').includes(part));

const loadScriptSuccessfully = async (doc: Document, url: string, key: string, crossOrigin?: string) => {
  const load = asyncLoadJs(url, crossOrigin, doc);
  const script = findScript(doc, key);
  expect(script).toBeDefined();
  (script!.onload as any)?.(new Event('load'));
  await expect(load).resolves.toBeUndefined();
  return script!;
};

// issue #589: asyncLoadJs 把相对地址原样赋给 script.src，浏览器按文档 base 解析，
// 并发加载不同目录的脚本时内部相对引用会互相串味。
// 修复 commit: 08fdce16
describe('asyncLoadJs 解析脚本地址 (08fdce16)', () => {
  test('根相对地址 /assets/x.js 解析为文档 origin 下的绝对 URL', async () => {
    const url = '/assets/regression-root-relative.js';
    let script: HTMLScriptElement | undefined;
    try {
      const load = asyncLoadJs(url);
      script = findScript(document, 'regression-root-relative.js');
      expect(script).toBeDefined();

      const src = script!.getAttribute('src');
      expect(src).toBe(new URL(url, document.baseURI).href);
      expect(new URL(src!).origin).toBe(new URL(document.baseURI).origin);

      (script!.onload as any)?.(new Event('load'));
      await expect(load).resolves.toBeUndefined();
    } finally {
      script?.remove();
    }
  });

  test.each([
    ['已有协议', 'https://cdn.example.test/assets/regression-https.js'],
    ['协议相对', '//cdn.example.test/assets/regression-protocol-relative.js'],
  ])('%s 地址原样保留', async (_name, url) => {
    let script: HTMLScriptElement | undefined;
    try {
      const key = url.slice(url.lastIndexOf('/') + 1);
      script = await loadScriptSuccessfully(document, url, key);
      expect(script.getAttribute('src')).toBe(url);
    } finally {
      script?.remove();
    }
  });

  test('baseURI 不可用时回退原始地址且不阻断加载', async () => {
    const doc = document.implementation.createHTMLDocument();
    Object.defineProperty(doc, 'baseURI', { value: '', configurable: true });
    const url = '/assets/regression-invalid-base.js';
    let script: HTMLScriptElement | undefined;
    try {
      script = await loadScriptSuccessfully(doc, url, 'regression-invalid-base.js');
      expect(script.getAttribute('src')).toBe(url);
    } finally {
      script?.remove();
    }
  });

  test('baseURI 非法时回退原始地址且不阻断加载', async () => {
    const doc = document.implementation.createHTMLDocument();
    Object.defineProperty(doc, 'baseURI', { value: 'not a valid base', configurable: true });
    const url = '/assets/regression-unparseable-base.js';
    let script: HTMLScriptElement | undefined;
    try {
      script = await loadScriptSuccessfully(doc, url, 'regression-unparseable-base.js');
      expect(script.getAttribute('src')).toBe(url);
    } finally {
      script?.remove();
    }
  });
});
