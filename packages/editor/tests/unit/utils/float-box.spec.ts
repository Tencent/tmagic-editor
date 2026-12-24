/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { afterEach, describe, expect, test } from 'vitest';

import { clampFloatBoxRect } from '@editor/utils/float-box';

const defaultWidth = globalThis.innerWidth;
const defaultHeight = globalThis.innerHeight;

const setViewport = (width: number, height: number) => {
  Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: height });
};

afterEach(() => setViewport(defaultWidth, defaultHeight));

describe('clampFloatBoxRect', () => {
  test('超出可视区域时贴边但不收缩宽高', () => {
    setViewport(800, 600);
    expect(clampFloatBoxRect({ left: 1200, top: 800, width: 1000, height: 900 })).toEqual({
      left: 0,
      top: 0,
      width: 1000,
      height: 900,
    });
  });

  test('浮窗比视口大时左上角贴边，尺寸保持不变', () => {
    setViewport(400, 300);
    expect(clampFloatBoxRect({ left: 100, top: 50, width: 500, height: 400 })).toEqual({
      left: 0,
      top: 0,
      width: 500,
      height: 400,
    });
  });

  test('上边界不限制在导航栏下方，负坐标才回到 0', () => {
    setViewport(1000, 800);
    expect(clampFloatBoxRect({ left: 10, top: 20, width: 300, height: 400 })).toEqual({
      left: 10,
      top: 20,
      width: 300,
      height: 400,
    });
    expect(clampFloatBoxRect({ left: -50, top: -60, width: 300, height: 400 })).toEqual({
      left: 0,
      top: 0,
      width: 300,
      height: 400,
    });
  });

  test('取不到视口尺寸时不收缩宽高，坐标夹到 0', () => {
    setViewport(0, 0);
    expect(clampFloatBoxRect({ left: 20, top: 10, width: 100, height: 100 })).toEqual({
      left: 0,
      top: 0,
      width: 100,
      height: 100,
    });
  });
});
