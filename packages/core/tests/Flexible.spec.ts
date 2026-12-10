/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test, vi } from 'vitest';

import Flexible from '../src/Flexible';

describe('Flexible', () => {
  test('实例化默认 designWidth=375 并设置 fontSize', () => {
    const f = new Flexible();
    expect(f.designWidth).toBe(375);
    expect(globalThis.document.body.style.fontSize).toBeDefined();
    f.destroy();
  });

  test('interactive 阶段创建实例时立即初始化 body 字号', () => {
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    const previousFontSize = document.body.style.fontSize;
    document.body.style.fontSize = '16px';
    const f = new Flexible();
    try {
      expect(document.body.style.fontSize).toBe('0.12rem');
    } finally {
      f.destroy();
      document.body.style.fontSize = previousFontSize;
      readyState.mockRestore();
    }
  });

  test('loading 阶段等待 DOMContentLoaded 再初始化字号', () => {
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    const previousFontSize = document.body.style.fontSize;
    document.body.style.fontSize = '16px';
    const f = new Flexible();
    try {
      expect(document.body.style.fontSize).toBe('16px');
      document.dispatchEvent(new Event('DOMContentLoaded'));
      expect(document.body.style.fontSize).toBe('0.12rem');
    } finally {
      f.destroy();
      document.body.style.fontSize = previousFontSize;
      readyState.mockRestore();
    }
  });

  test('options.designWidth 触发 refreshRem 与 fontSize 写入', () => {
    const f = new Flexible({ designWidth: 750 });
    expect(f.designWidth).toBe(750);
    expect(globalThis.document.documentElement.style.fontSize).toMatch(/px$/);
    f.destroy();
  });

  test('setDesignWidth 更新数值并 refresh', () => {
    const f = new Flexible();
    f.setDesignWidth(414);
    expect(f.designWidth).toBe(414);
    f.destroy();
  });

  test('correctRem 在探针不可测量时保留原字号', () => {
    const f = new Flexible();
    const offsetWidth = vi.spyOn(globalThis.HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(0);
    try {
      expect(f.correctRem(100)).toBe(100);
      offsetWidth.mockReturnValue(80);
      expect(f.correctRem(100)).toBe(125);
    } finally {
      offsetWidth.mockRestore();
      f.destroy();
    }
  });

  test('correctRem 根据计算偏差调整字体', () => {
    const f = new Flexible();
    const fontSize = 100;
    const result = f.correctRem(fontSize);
    expect(typeof result).toBe('number');
    f.destroy();
  });

  test('resize 事件 debounce 调用 refreshRem', () => {
    vi.useFakeTimers();
    try {
      const f = new Flexible();
      const spy = vi.spyOn(f, 'refreshRem').mockImplementation(() => undefined);
      globalThis.dispatchEvent(new Event('resize'));
      expect(spy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(300);
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
      f.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  test('destroy 取消待执行的 resize 刷新', () => {
    vi.useFakeTimers();
    const f = new Flexible();
    const refreshRem = vi.spyOn(f, 'refreshRem').mockImplementation(() => undefined);
    try {
      globalThis.dispatchEvent(new Event('resize'));
      f.destroy();
      vi.advanceTimersByTime(300);
      expect(refreshRem).not.toHaveBeenCalled();
    } finally {
      f.destroy();
      refreshRem.mockRestore();
      vi.useRealTimers();
    }
  });

  test('pageshow persisted 触发 resize 处理', () => {
    vi.useFakeTimers();
    try {
      const f = new Flexible();
      const spy = vi.spyOn(f, 'refreshRem').mockImplementation(() => undefined);
      const evt = new Event('pageshow') as any;
      evt.persisted = true;
      globalThis.dispatchEvent(evt);

      vi.advanceTimersByTime(300);
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
      f.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
