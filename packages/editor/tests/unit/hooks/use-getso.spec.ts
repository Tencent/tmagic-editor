/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';

import { useGetSo } from '@editor/hooks/use-getso';

vi.mock('gesto', () => {
  const handlers = new Map<string, (...args: any[]) => void>();
  class FakeGesto {
    public static last: FakeGesto;
    public stop = vi.fn();
    public unset = vi.fn();
    constructor() {
      (FakeGesto as any).last = this;
    }
    public on(event: string, fn: (...args: any[]) => void) {
      handlers.set(event, fn);
      return this;
    }
  }
  (FakeGesto as any).__handlers = handlers;
  return { default: FakeGesto };
});

describe('useGetSo', () => {
  test('挂载后注册 drag/dragStart/dragEnd', async () => {
    const comp = defineComponent({
      setup() {
        const target = useTemplateRef<HTMLDivElement>('t');
        const emit = vi.fn();
        useGetSo(target as any, emit as any);
        return () => h('div', { ref: 't' });
      },
    });
    mount(comp);
    await nextTick();
    const gestoMod: any = (await import('gesto')).default;
    const handlers: Map<string, (...args: any[]) => void> = gestoMod.__handlers;
    expect(handlers.get('drag')).toBeTypeOf('function');
    expect(handlers.get('dragStart')).toBeTypeOf('function');
    expect(handlers.get('dragEnd')).toBeTypeOf('function');
  });

  test('drag 时 emit change，dragStart/dragEnd 切换 isDragging', async () => {
    let captured: any;
    const emit = vi.fn();
    const comp = defineComponent({
      setup() {
        const target = useTemplateRef<HTMLDivElement>('t');
        captured = useGetSo(target as any, emit as any);
        return () => h('div', { ref: 't' });
      },
    });
    mount(comp);
    await nextTick();
    const gestoMod: any = (await import('gesto')).default;
    const handlers: Map<string, (...args: any[]) => void> = gestoMod.__handlers;

    handlers.get('dragStart')?.();
    expect(captured.isDragging.value).toBe(true);

    handlers.get('drag')?.({ x: 1 });
    expect(emit).toHaveBeenCalledWith('change', { x: 1 });

    handlers.get('dragEnd')?.();
    expect(captured.isDragging.value).toBe(false);
  });

  test('target 为空时不会创建 Gesto', () => {
    const comp = defineComponent({
      setup() {
        const target = useTemplateRef<HTMLDivElement>('not-exist');
        useGetSo(target as any, vi.fn());
        return () => h('div');
      },
    });
    expect(() => mount(comp)).not.toThrow();
  });

  test('拖拽期间挂全屏遮罩，结束后移除', async () => {
    let captured: any;
    const comp = defineComponent({
      setup() {
        const target = useTemplateRef<HTMLDivElement>('t');
        captured = useGetSo(target as any, vi.fn() as any);
        return () => h('div', { ref: 't' });
      },
    });
    const wrapper = mount(comp);
    await nextTick();
    const gestoMod: any = (await import('gesto')).default;
    const handlers: Map<string, (...args: any[]) => void> = gestoMod.__handlers;

    // dragStart 在 mousedown 时触发，纯点击不挂遮罩，避免吞掉 Resizer 的 dblclick
    handlers.get('dragStart')?.();
    expect(document.querySelector('.m-editor-resizer-drag-mask')).toBeNull();

    // 真实位移后才挂遮罩，同一轮拖拽重复 drag 只保留一个遮罩
    handlers.get('drag')?.({ x: 1 });
    handlers.get('drag')?.({ x: 2 });
    expect(document.querySelectorAll('.m-editor-resizer-drag-mask')).toHaveLength(1);

    handlers.get('dragEnd')?.();
    expect(document.querySelector('.m-editor-resizer-drag-mask')).toBeNull();
    expect(captured.isDragging.value).toBe(false);

    // 拖拽中卸载也要收掉遮罩，否则整个编辑器点不动
    handlers.get('drag')?.({ x: 3 });
    expect(document.querySelector('.m-editor-resizer-drag-mask')).not.toBeNull();
    wrapper.unmount();
    expect(document.querySelector('.m-editor-resizer-drag-mask')).toBeNull();
  });

  test('dragEnd 丢失时由全局 pointerup 兜底移除遮罩', async () => {
    const comp = defineComponent({
      setup() {
        const target = useTemplateRef<HTMLDivElement>('t');
        useGetSo(target as any, vi.fn() as any);
        return () => h('div', { ref: 't' });
      },
    });
    const wrapper = mount(comp);
    await nextTick();
    const gestoMod: any = (await import('gesto')).default;
    const handlers: Map<string, (...args: any[]) => void> = gestoMod.__handlers;

    handlers.get('dragStart')?.();
    handlers.get('drag')?.({ x: 1 });
    expect(document.querySelector('.m-editor-resizer-drag-mask')).not.toBeNull();

    globalThis.window.dispatchEvent(new Event('pointerup'));
    expect(document.querySelector('.m-editor-resizer-drag-mask')).toBeNull();

    wrapper.unmount();
  });

  test('拖拽中失焦/页面隐藏时移除遮罩并终止拖拽，避免结束后继续响应鼠标移动', async () => {
    let captured: any;
    const comp = defineComponent({
      setup() {
        const target = useTemplateRef<HTMLDivElement>('t');
        captured = useGetSo(target as any, vi.fn() as any);
        return () => h('div', { ref: 't' });
      },
    });
    const wrapper = mount(comp);
    await nextTick();
    const gestoMod: any = (await import('gesto')).default;
    const handlers: Map<string, (...args: any[]) => void> = gestoMod.__handlers;
    const fakeGesto = gestoMod.last;

    handlers.get('dragStart')?.();
    handlers.get('drag')?.({ x: 1 });
    expect(document.querySelector('.m-editor-resizer-drag-mask')).not.toBeNull();

    globalThis.window.dispatchEvent(new Event('blur'));
    expect(document.querySelector('.m-editor-resizer-drag-mask')).toBeNull();
    expect(fakeGesto.stop).toHaveBeenCalledTimes(1);
    expect(captured.isDragging.value).toBe(false);

    // 页面隐藏走同一兜底
    handlers.get('dragStart')?.();
    handlers.get('drag')?.({ x: 2 });
    globalThis.document.dispatchEvent(new Event('visibilitychange'));
    expect(document.querySelector('.m-editor-resizer-drag-mask')).toBeNull();
    expect(fakeGesto.stop).toHaveBeenCalledTimes(2);

    wrapper.unmount();
  });
});
