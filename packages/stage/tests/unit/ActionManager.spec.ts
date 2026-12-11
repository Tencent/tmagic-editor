/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { MoveableOptions } from 'moveable';

import { Env } from '@tmagic/core';

import ActionManager from '../../src/ActionManager';
import { AbleActionEventType, ContainerHighlightType } from '../../src/const';
import type { ActionManagerConfig } from '../../src/types';

const mouseAtOrigin = (): MouseEvent => new MouseEvent('click', { clientX: 0, clientY: 0 });

vi.mock('moveable-helper', () => ({
  default: {
    create: () => ({
      clear: vi.fn(),
      onResizeStart: vi.fn(),
      onResize: vi.fn(),
      onDragStart: vi.fn(),
      onDrag: vi.fn(),
      onRotateStart: vi.fn(),
      onRotate: vi.fn(),
      onScaleStart: vi.fn(),
      onScale: vi.fn(),
      onResizeGroupStart: vi.fn(),
      onResizeGroup: vi.fn(),
      onDragGroupStart: vi.fn(),
      onDragGroup: vi.fn(),
      getFrame: vi.fn(() => ({
        get: vi.fn(() => 'transform(1)'),
        toCSSObject: () => ({ transform: 'rotate(10deg)' }),
        properties: { transform: { translate: { value: ['0', '0'] } } },
      })),
    }),
  },
}));
vi.mock('moveable', () => ({
  default: class MockMoveable {
    on() {
      return this;
    }
    off() {
      return this;
    }
    destroy() {}
    request() {}
    updateRect() {}
    updateTarget() {}
    dragStart() {}
  },
}));
vi.mock('../../src/MoveableActionsAble', () => ({
  default: () => ({ name: 'actions' }),
}));

const createConfig = (overrides: Partial<ActionManagerConfig> = {}): ActionManagerConfig => {
  const container = globalThis.document.createElement('div');
  globalThis.document.body.appendChild(container);
  Object.defineProperty(container, 'clientWidth', { value: 800, configurable: true });
  Object.defineProperty(container, 'clientHeight', { value: 600, configurable: true });
  return {
    container,
    getTargetElement: () => null,
    getElementsFromPoint: () => [],
    getRenderDocument: () => globalThis.document,
    getRootContainer: () => undefined,
    ...overrides,
  };
};

describe('ActionManager - alwaysMultiSelect', () => {
  let am: ActionManager | null = null;

  beforeEach(() => {
    globalThis.document.body.innerHTML = '';
  });

  afterEach(() => {
    am?.destroy();
    am = null;
  });

  test('默认配置下不会自动开启多选状态', () => {
    am = new ActionManager(createConfig());
    expect((am as any).isMultiSelectStatus).toBe(false);
    expect((am as any).alwaysMultiSelect).toBe(false);
  });

  test('alwaysMultiSelect=true 构造后即处于多选状态', () => {
    am = new ActionManager(createConfig({ alwaysMultiSelect: true }));
    expect((am as any).isMultiSelectStatus).toBe(true);
    expect((am as any).alwaysMultiSelect).toBe(true);
  });

  test('disabledMultiSelect=true 时 alwaysMultiSelect=true 也不会开启多选', () => {
    am = new ActionManager(
      createConfig({
        disabledMultiSelect: true,
        alwaysMultiSelect: true,
      }),
    );
    expect((am as any).isMultiSelectStatus).toBe(false);
    expect((am as any).disabledMultiSelect).toBe(true);
  });

  test('setAlwaysMultiSelect(true) 切换为多选状态', () => {
    am = new ActionManager(createConfig());
    expect((am as any).isMultiSelectStatus).toBe(false);

    am.setAlwaysMultiSelect(true);
    expect((am as any).alwaysMultiSelect).toBe(true);
    expect((am as any).isMultiSelectStatus).toBe(true);

    am.setAlwaysMultiSelect(false);
    expect((am as any).alwaysMultiSelect).toBe(false);
    expect((am as any).isMultiSelectStatus).toBe(false);
  });

  test('setAlwaysMultiSelect 不能突破 disabledMultiSelect 限制', () => {
    am = new ActionManager(createConfig({ disabledMultiSelect: true }));
    am.setAlwaysMultiSelect(true);
    expect((am as any).alwaysMultiSelect).toBe(true);
    expect((am as any).isMultiSelectStatus).toBe(false);
  });

  test('disableMultiSelect() 会重置多选状态', () => {
    am = new ActionManager(createConfig({ alwaysMultiSelect: true }));
    expect((am as any).isMultiSelectStatus).toBe(true);

    am.disableMultiSelect();
    expect((am as any).disabledMultiSelect).toBe(true);
    expect((am as any).isMultiSelectStatus).toBe(false);
  });

  test('enableMultiSelect() 后若 alwaysMultiSelect=true 恢复多选状态', () => {
    am = new ActionManager(createConfig({ alwaysMultiSelect: true }));
    am.disableMultiSelect();
    expect((am as any).isMultiSelectStatus).toBe(false);

    am.enableMultiSelect();
    expect((am as any).disabledMultiSelect).toBe(false);
    expect((am as any).isMultiSelectStatus).toBe(true);
  });

  test('setGuidelines / clearGuides 代理到 dr/multiDr', () => {
    am = new ActionManager(createConfig());
    expect(() => am.setGuidelines('horizontal' as any, [10])).not.toThrow();
    expect(() => am.clearGuides()).not.toThrow();
  });

  test('select / isSelectedEl / getSelectedEl', () => {
    am = new ActionManager(createConfig());
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'n1';
    am.select(el);
    expect(am.getSelectedEl()).toBe(el);
    expect(am.isSelectedEl(el)).toBe(true);
  });

  test('highlight 选中元素不高亮', () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'n1';
    am = new ActionManager(
      createConfig({
        getTargetElement: () => el,
      }),
    );
    am.select(el);
    am.highlight('n1');
    expect(am.getHighlightEl()).toBeUndefined();
  });

  test('getElementFromPoint 返回第一个可选中元素', async () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'n1';
    am = new ActionManager(
      createConfig({
        getElementsFromPoint: () => [el],
        canSelect: () => true,
      }),
    );
    const result = await am.getElementFromPoint(mouseAtOrigin());
    expect(result).toBe(el);
  });

  test('canMultiSelect 在 page 元素上返回 false 并 stop', () => {
    am = new ActionManager(createConfig({ alwaysMultiSelect: true }));
    const pageEl = globalThis.document.createElement('div');
    pageEl.className = 'magic-ui-page';
    let stopped = false;
    expect(am.canMultiSelect(pageEl, () => (stopped = true))).toBe(false);
    expect(stopped).toBe(true);
  });

  test('multiSelect 收集目标元素', () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'n1';
    am = new ActionManager(
      createConfig({
        getTargetElement: (id) => (id === 'n1' ? el : null),
      }),
    );
    am.multiSelect(['n1']);
    expect(am.getSelectedElList()).toEqual([el]);
  });

  test('destroy 清理实例', () => {
    am = new ActionManager(createConfig());
    expect(() => am?.destroy()).not.toThrow();
    am = null;
  });

  test('destroy 后解绑全局键盘监听，重建实例不会叠加触发', () => {
    const ctrl = new Env().isMac ? 'meta' : 'ctrl';
    const keyCode = ctrl === 'meta' ? 91 : 17;
    const key = ctrl === 'meta' ? 'Meta' : 'Control';

    am = new ActionManager(createConfig());
    am.destroy();
    am = null;

    const next = new ActionManager(createConfig());
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key, keyCode, bubbles: true } as any));
    expect((next as any).isMultiSelectStatus).toBe(true);

    // 销毁后再次按下不应再改变已销毁实例的状态，监听已从 KeyController.global 上摘掉
    next.destroy();
    globalThis.dispatchEvent(new KeyboardEvent('keyup', { key, keyCode, bubbles: true } as any));
    expect((next as any).isMultiSelectStatus).toBe(true);
  });
});

describe('ActionManager - 交互与事件', () => {
  let am: ActionManager | null = null;

  beforeEach(() => {
    globalThis.document.body.innerHTML = '';
    vi.useFakeTimers();
  });

  afterEach(() => {
    am?.destroy();
    am = null;
    vi.useRealTimers();
  });

  test('highlight 派发 highlight 事件', () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'h1';
    el.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.appendChild(el);
    am = new ActionManager(
      createConfig({
        getTargetElement: () => el,
      }),
    );
    const fn = vi.fn();
    am.on('highlight', fn);
    am.highlight('h1');
    expect(fn).toHaveBeenCalledWith(el);
  });

  test('getNextElementFromPoint 跳过第一个可选中元素', async () => {
    const el1 = globalThis.document.createElement('div');
    el1.dataset.tmagicId = 'n1';
    const el2 = globalThis.document.createElement('div');
    el2.dataset.tmagicId = 'n2';
    am = new ActionManager(
      createConfig({
        getElementsFromPoint: () => [el1, el2],
        canSelect: () => true,
      }),
    );
    const result = await am.getNextElementFromPoint(mouseAtOrigin());
    expect(result).toBe(el2);
  });

  test('delayedMarkContainer 延迟高亮容器', async () => {
    const containerEl = globalThis.document.createElement('div');
    containerEl.dataset.tmagicId = 'container_1';
    am = new ActionManager(
      createConfig({
        containerHighlightType: ContainerHighlightType.DEFAULT,
        getElementsFromPoint: () => [containerEl],
        isContainer: async () => true,
      }),
    );
    const id = am.delayedMarkContainer(mouseAtOrigin());
    expect(id).toBeDefined();
    vi.advanceTimersByTime(900);
    await Promise.resolve();
    expect(containerEl.classList.contains('tmagic-stage-container-highlight')).toBe(true);
  });

  test('delayedMarkContainer 未配置 containerHighlightType 时不标记容器', () => {
    am = new ActionManager(createConfig({ isContainer: async () => true }));
    expect(am.delayedMarkContainer(mouseAtOrigin())).toBeUndefined();
  });

  test('delayedMarkContainer alt 模式下需按住 alt 才标记容器', () => {
    am = new ActionManager(
      createConfig({
        containerHighlightType: ContainerHighlightType.ALT,
        isContainer: async () => true,
      }),
    );
    expect(am.delayedMarkContainer(mouseAtOrigin())).toBeUndefined();
    (am as any).isAltKeydown = true;
    expect(am.delayedMarkContainer(mouseAtOrigin())).toBeDefined();
  });

  test('containerHighlightAddOnly 开启时拖动已有组件不标记容器', () => {
    const containerEl = globalThis.document.createElement('div');
    containerEl.dataset.tmagicId = 'container_1';
    am = new ActionManager(
      createConfig({
        containerHighlightType: ContainerHighlightType.DEFAULT,
        containerHighlightAddOnly: true,
        getElementsFromPoint: () => [containerEl],
        isContainer: async () => true,
      }),
    );
    expect(am.delayedMarkContainer(mouseAtOrigin(), [globalThis.document.createElement('div')])).toBeUndefined();
    vi.advanceTimersByTime(900);
    expect(containerEl.classList.contains('tmagic-stage-container-highlight')).toBe(false);
  });

  test('containerHighlightAddOnly 开启时新增组件仍按 containerHighlightType 标记容器', async () => {
    const containerEl = globalThis.document.createElement('div');
    containerEl.dataset.tmagicId = 'container_1';
    am = new ActionManager(
      createConfig({
        containerHighlightType: ContainerHighlightType.DEFAULT,
        containerHighlightAddOnly: true,
        getElementsFromPoint: () => [containerEl],
        isContainer: async () => true,
      }),
    );
    expect(am.delayedMarkContainer(mouseAtOrigin(), [], true)).toBeDefined();
    vi.advanceTimersByTime(900);
    await Promise.resolve();
    expect(containerEl.classList.contains('tmagic-stage-container-highlight')).toBe(true);
  });

  test('containerHighlightAddOnly 开启且 containerHighlightType 为 alt 时新增组件也需按住 alt', () => {
    am = new ActionManager(
      createConfig({
        containerHighlightType: ContainerHighlightType.ALT,
        containerHighlightAddOnly: true,
        isContainer: async () => true,
      }),
    );
    expect(am.delayedMarkContainer(mouseAtOrigin(), [], true)).toBeUndefined();
    (am as any).isAltKeydown = true;
    expect(am.delayedMarkContainer(mouseAtOrigin(), [], true)).toBeDefined();
  });

  test('containerHighlightAddOnly 开启时结束标记仍清理高亮但不返回容器', () => {
    const containerEl = globalThis.document.createElement('div');
    containerEl.classList.add('tmagic-stage-container-highlight');
    globalThis.document.body.appendChild(containerEl);
    am = new ActionManager(
      createConfig({
        containerHighlightType: ContainerHighlightType.DEFAULT,
        containerHighlightAddOnly: true,
      }),
    );

    expect((am as any).markContainerEnd()).toBeNull();
    expect(containerEl.classList.contains('tmagic-stage-container-highlight')).toBe(false);
  });

  test('updateMoveableOptions / getDragStatus 可调用', () => {
    am = new ActionManager(createConfig());
    expect(() => am.updateMoveableOptions()).not.toThrow();
    expect(am.getDragStatus()).toBeDefined();
  });

  test('moveableOptions 为函数时会注入选中上下文', () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'opt';
    const optionsFn = vi.fn(() => ({ draggable: false }));
    am = new ActionManager(createConfig({ moveableOptions: optionsFn }));
    am.select(el);
    am.updateMoveable(el);
    expect(optionsFn).toHaveBeenCalled();
  });

  test('dblclick / mouseleave 事件透传', () => {
    am = new ActionManager(createConfig());
    const dbl = vi.fn();
    const leave = vi.fn();
    am.on('dblclick', dbl);
    am.on('mouseleave', leave);
    am.container.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    am.container.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    expect(dbl).toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(leave).toHaveBeenCalled();
  });

  test('dr 触发 remove / select-parent / rerender 事件', () => {
    am = new ActionManager(createConfig());
    const removeFn = vi.fn();
    const parentFn = vi.fn();
    const rerenderFn = vi.fn();
    am.on('remove', removeFn);
    am.on('select-parent', parentFn);
    am.on('rerender', rerenderFn);

    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'rm';
    el.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.appendChild(el);
    am.select(el);

    (am as any).dr?.emit(AbleActionEventType.REMOVE);
    (am as any).dr?.emit(AbleActionEventType.SELECT_PARENT);
    (am as any).dr?.emit(AbleActionEventType.RERENDER);
    expect(removeFn).toHaveBeenCalled();
    expect(parentFn).toHaveBeenCalled();
    expect(rerenderFn).toHaveBeenCalled();
  });

  test('wheel 事件清除高亮', async () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'w1';
    el.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.appendChild(el);
    am = new ActionManager(
      createConfig({
        getTargetElement: () => el,
        getElementsFromPoint: () => [el],
      }),
    );
    am.highlight('w1');
    am.container.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
    expect(am.getHighlightEl()).toBeUndefined();
  });

  test('addContainerHighlightClassName 支持 canDropIn 重定向', async () => {
    const containerEl = globalThis.document.createElement('div');
    containerEl.dataset.tmagicId = 'outer';
    const innerEl = globalThis.document.createElement('div');
    innerEl.dataset.tmagicId = 'inner';
    am = new ActionManager(
      createConfig({
        containerHighlightType: ContainerHighlightType.DEFAULT,
        getElementsFromPoint: () => [containerEl],
        isContainer: async () => true,
        canDropIn: () => 'inner',
        getTargetElement: (id) => (id === 'inner' ? innerEl : null),
      }),
    );
    await am.addContainerHighlightClassName(mouseAtOrigin(), []);
    expect(innerEl.classList.contains('tmagic-stage-container-highlight')).toBe(true);
  });

  test('addContainerHighlightClassName canDropIn 返回 false 跳过高亮', async () => {
    const containerEl = globalThis.document.createElement('div');
    containerEl.dataset.tmagicId = 'blocked';
    am = new ActionManager(
      createConfig({
        getElementsFromPoint: () => [containerEl],
        isContainer: async () => true,
        canDropIn: () => false,
      }),
    );
    await am.addContainerHighlightClassName(mouseAtOrigin(), []);
    expect(containerEl.classList.contains('tmagic-stage-container-highlight')).toBe(false);
  });

  test('highlight getTargetElement 异常时清除高亮', () => {
    am = new ActionManager(
      createConfig({
        getTargetElement: () => {
          throw new Error('fail');
        },
      }),
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    am.highlight('bad');
    expect(am.getHighlightEl()).toBeUndefined();
    warn.mockRestore();
  });

  test('getMoveableOption 多选时返回 multiDr 配置', () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'm1';
    el.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.appendChild(el);
    am = new ActionManager(
      createConfig({
        moveableOptions: { draggable: true },
        getTargetElement: (id) => (id === 'm1' ? el : null),
      }),
    );
    am.multiSelect(['m1']);
    expect(am.getMoveableOption('draggable' satisfies keyof MoveableOptions)).toBeDefined();
  });

  test('isElCanSelect 多选状态下走 canMultiSelect', async () => {
    const el1 = globalThis.document.createElement('div');
    el1.dataset.tmagicId = 'ms1';
    el1.style.cssText = 'position:absolute;width:10px;height:10px;';
    const el2 = globalThis.document.createElement('div');
    el2.dataset.tmagicId = 'ms2';
    el2.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.append(el1, el2);
    am = new ActionManager(createConfig({ alwaysMultiSelect: true }));
    am.select(el1);
    const stop = vi.fn();
    expect(await am.isElCanSelect(el2, new MouseEvent('click'), stop)).toBe(true);
  });

  test('multiDr update 事件透传为 multi-update', () => {
    am = new ActionManager(createConfig());
    const fn = vi.fn();
    am.on('multi-update', fn);
    (am as any).multiDr?.emit('update', { data: [], parentEl: null });
    expect(fn).toHaveBeenCalled();
  });

  test('multiDr sort 事件透传为 sort', () => {
    am = new ActionManager(createConfig());
    const fn = vi.fn();
    am.on('sort', fn);
    const data = { src: 'a', dist: 'a', srcIds: ['a', 'b'], index: 2 };
    (am as any).multiDr?.emit('sort', data);
    expect(fn).toHaveBeenCalledWith(data);
  });

  test('mousedown 与 mouseup 触发单选', async () => {
    const el = globalThis.document.createElement('div');
    el.dataset.tmagicId = 'pick';
    el.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.appendChild(el);
    am = new ActionManager(
      createConfig({
        getElementsFromPoint: () => [el],
      }),
    );
    const before = vi.fn();
    const selected = vi.fn();
    am.on('before-select', before);
    am.on('select', selected);

    am.container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    globalThis.document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));

    expect(before).toHaveBeenCalledWith(el, expect.any(MouseEvent));
    expect(selected).toHaveBeenCalledWith(null, expect.any(MouseEvent));
  });

  test('点在画布空白处不触发选中', async () => {
    am = new ActionManager(createConfig({ getElementsFromPoint: () => [] }));
    const before = vi.fn();
    am.on('before-select', before);
    am.container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    expect(before).not.toHaveBeenCalled();
  });

  test('点击画布空白处后仍可悬停高亮', async () => {
    const element = globalThis.document.createElement('div');
    element.dataset.tmagicId = 'hover-target';
    globalThis.document.body.appendChild(element);
    const getElementsFromPoint = vi.fn().mockReturnValueOnce([]).mockReturnValue([element]);

    am = new ActionManager(
      createConfig({
        getElementsFromPoint,
        getTargetElement: () => element,
      }),
    );
    const highlighted = vi.fn();
    am.on('highlight', highlighted);

    am.container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    await vi.waitFor(() => expect(getElementsFromPoint).toHaveBeenCalledTimes(1));
    globalThis.document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    am.container.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));

    await vi.waitFor(() => expect(highlighted).toHaveBeenCalledWith(element));
  });

  test('点击拖拽热区、控制点和中键不触发选中', async () => {
    am = new ActionManager(createConfig());
    const before = vi.fn();
    am.on('before-select', before);
    const cases = ['moveable-area', 'moveable-control', 'moveable-button'];
    for (const className of cases) {
      const el = globalThis.document.createElement('div');
      el.className = className;
      am.container.appendChild(el);
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    }
    am.container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 1 }));
    await Promise.resolve();
    expect(before).not.toHaveBeenCalled();
  });

  test('多选按下加入列表，再次点击已选节点会取消', async () => {
    const first = globalThis.document.createElement('div');
    first.dataset.tmagicId = 'm1';
    first.style.cssText = 'position:absolute;width:10px;height:10px;';
    const second = globalThis.document.createElement('div');
    second.dataset.tmagicId = 'm2';
    second.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.append(first, second);
    let point: HTMLElement[] = [second];
    am = new ActionManager(
      createConfig({
        getElementsFromPoint: () => point,
      }),
    );
    am.setSelectedEl(first);
    (am as any).isMultiSelectStatus = true;
    const before = vi.fn();
    const multi = vi.fn();
    am.on('before-multi-select', before);
    am.on('multi-select', multi);

    am.container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    expect(before).toHaveBeenCalledWith([first, second]);
    globalThis.document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(multi).toHaveBeenCalledWith([first, second], expect.any(MouseEvent));

    const page = globalThis.document.createElement('div');
    page.className = 'magic-ui-page';
    am.setSelectedEl(page);
    point = [first];
    am.container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    expect(am.getSelectedElList().map((el) => el.dataset.tmagicId)).toEqual(['m2']);
  });

  test('多选时页面节点不会进入选中列表', async () => {
    const page = globalThis.document.createElement('div');
    page.className = 'magic-ui-page';
    page.dataset.tmagicId = 'page';
    const node = globalThis.document.createElement('div');
    node.dataset.tmagicId = 'child';
    node.style.cssText = 'position:absolute;width:10px;height:10px;';
    globalThis.document.body.append(page, node);
    am = new ActionManager(createConfig({ getElementsFromPoint: () => [node] }));
    am.setSelectedEl(page);
    (am as any).isMultiSelectStatus = true;
    am.container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    expect(am.getSelectedElList()).toEqual([node]);
  });
});
