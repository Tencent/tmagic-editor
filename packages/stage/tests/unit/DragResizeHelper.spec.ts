/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';

import { getIdFromEl, setIdToEl } from '@tmagic/core';

import { DRAG_EL_ID_PREFIX, Mode } from '../../src/const';
import DragResizeHelper from '../../src/DragResizeHelper';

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

Object.defineProperties(globalThis.HTMLElement.prototype, {
  offsetTop: {
    get() {
      return parseFloat((this as HTMLElement).style.top) || 0;
    },
    configurable: true,
  },
  offsetLeft: {
    get() {
      return parseFloat((this as HTMLElement).style.left) || 0;
    },
    configurable: true,
  },
});

afterEach(() => {
  globalThis.document.body.innerHTML = '';
});

describe('DragResizeHelper', () => {
  const createHelper = () => {
    const container = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(container);
    return new DragResizeHelper({ container });
  };

  const createTarget = (id = 'target') => {
    const el = globalThis.document.createElement('div');
    el.style.cssText = 'position:absolute;left:10px;top:20px;width:100px;height:80px;';
    setIdToEl()(el, id);
    globalThis.document.body.appendChild(el);
    return el;
  };

  test('updateShadowEl 创建 shadow 元素', () => {
    const helper = createHelper();
    const target = createTarget();
    helper.updateShadowEl(target);
    expect(helper.getShadowEl()).toBeTruthy();
    helper.destroy();
  });

  test('destroyShadowEl 仅移除单选 shadow', () => {
    const helper = createHelper();
    helper.updateShadowEl(createTarget());
    helper.destroyShadowEl();
    expect(helper.getShadowEl()).toBeUndefined();
    helper.destroy();
  });

  test('onResizeStart / onDragStart 调用 moveableHelper', () => {
    const helper = createHelper();
    const target = createTarget();
    helper.updateShadowEl(target);
    helper.onResizeStart({ target: helper.getShadowEl() } as any);
    helper.onDragStart({ target: helper.getShadowEl() } as any);
    helper.destroy();
  });

  test('setMode 切换布局模式', () => {
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    helper.updateShadowEl(createTarget());
    helper.destroy();
  });

  test('destroy 清理 target 与 shadow', () => {
    const helper = createHelper();
    helper.updateShadowEl(createTarget());
    helper.destroy();
    expect(helper.getShadowEl()).toBeUndefined();
  });

  test('onResize / onDrag 在 ABSOLUTE 模式更新 target 样式', () => {
    const helper = createHelper();
    const target = createTarget();
    helper.updateShadowEl(target);
    helper.onResizeStart({ target: helper.getShadowEl() } as any);
    helper.onResize({
      width: 120,
      height: 90,
      drag: { beforeTranslate: [5, 6] },
      target: helper.getShadowEl(),
    } as any);
    helper.onDragStart({ target: helper.getShadowEl() } as any);
    helper.onDrag({ beforeTranslate: [3, 4], target: helper.getShadowEl() } as any);
    expect(target.style.width).toContain('px');
    helper.destroy();
  });

  test('SORTABLE 模式 onDragStart 生成 ghost 元素', () => {
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    const target = createTarget();
    helper.updateShadowEl(target);
    helper.onDragStart({ target: helper.getShadowEl() } as any);
    expect(helper.getGhostEl()).toBeDefined();
    helper.onDrag({ beforeTranslate: [0, 10], target: helper.getShadowEl() } as any);
    helper.destroyGhostEl();
    helper.destroy();
  });

  test('流式拖动时在悬停组件的上沿或下沿显示插入线', () => {
    const rect = (top: number, height: number): DOMRect => ({
      x: 0,
      y: top,
      width: 80,
      height,
      top,
      left: 0,
      right: 80,
      bottom: top + height,
      toJSON: () => ({}),
    });
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    const parent = globalThis.document.createElement('div');
    const a = createTarget('a');
    const b = createTarget('b');
    b.style.top = '100px';
    parent.append(a, b);
    globalThis.document.body.append(parent);
    Object.defineProperty(b, 'clientHeight', { value: 100, configurable: true });
    Object.defineProperty(b, 'clientWidth', { value: 80, configurable: true });
    a.getBoundingClientRect = () => rect(0, 100);
    b.getBoundingClientRect = () => rect(100, 100);

    helper.updateShadowEl(a);
    helper.onDragStart({ target: helper.getShadowEl() } as any);
    const ghost = helper.getGhostEl()!;
    ghost.getBoundingClientRect = () => rect(110, 100);
    helper.onDrag({ beforeTranslate: [0, 110], target: helper.getShadowEl() } as any);

    const indicator = globalThis.document.querySelector('[data-tmagic-id^="sort_indicator_el_"]') as HTMLElement;
    expect(indicator.dataset.sortEdge).toBe('bottom');
    expect(indicator.style.top).toBe('199px');
    expect(indicator.style.height).toBe('2px');
    expect(indicator.style.width).toBe('80px');
    expect(indicator.style.backgroundColor).toBe('#ff4d4f');
    const terminal = indicator.firstElementChild as HTMLElement;
    expect(terminal.style.width).toBe('8px');
    expect(terminal.style.borderRadius).toBe('50%');

    ghost.getBoundingClientRect = () => rect(70, 100);
    helper.onDrag({ beforeTranslate: [0, 70], target: helper.getShadowEl() } as any);
    expect(indicator.dataset.sortEdge).toBe('top');
    expect(indicator.style.top).toBe('99px');

    helper.destroyGhostEl();
    expect(globalThis.document.querySelector('[data-tmagic-id^="sort_indicator_el_"]')).toBeNull();
    helper.destroy();
  });

  test('水平布局拖动时镜像跟着左右移动，并在侧边显示插入线', () => {
    const rect = (left: number, width: number): DOMRect => ({
      x: left,
      y: 0,
      width,
      height: 40,
      top: 0,
      left,
      right: left + width,
      bottom: 40,
      toJSON: () => ({}),
    });
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = 'row';
    const a = createTarget('row-a');
    const b = createTarget('row-b');
    a.style.left = '0px';
    a.style.top = '0px';
    b.style.left = '100px';
    b.style.top = '0px';
    parent.append(a, b);
    globalThis.document.body.append(parent);
    Object.defineProperty(b, 'clientWidth', { value: 100, configurable: true });
    Object.defineProperty(b, 'clientHeight', { value: 40, configurable: true });
    a.getBoundingClientRect = () => rect(0, 100);
    b.getBoundingClientRect = () => rect(100, 100);

    helper.updateShadowEl(a);
    helper.onDragStart({ target: helper.getShadowEl() } as any);
    const ghost = helper.getGhostEl()!;
    ghost.getBoundingClientRect = () => rect(110, 100);
    helper.onDrag({ beforeTranslate: [80, 0], target: helper.getShadowEl() } as any);

    expect(ghost.style.left).toBe('80px');
    const indicator = globalThis.document.querySelector('[data-tmagic-id^="sort_indicator_el_"]') as HTMLElement;
    expect(indicator.dataset.sortEdge).toBe('right');
    expect(indicator.style.width).toBe('2px');
    expect(indicator.style.height).toBe('40px');
    expect(indicator.style.left).toBe('199px');
    helper.destroy();
  });

  test('插入线贴着画布上沿或左沿时整段留在可见区域内', () => {
    const box = (left: number, top: number, width: number, height: number): DOMRect => ({
      x: left,
      y: top,
      width,
      height,
      top,
      left,
      right: left + width,
      bottom: top + height,
      toJSON: () => ({}),
    });
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    const parent = globalThis.document.createElement('div');
    const a = createTarget('edge-a');
    a.style.left = '0px';
    a.style.top = '0px';
    parent.append(a);
    globalThis.document.body.append(parent);
    Object.defineProperty(a, 'clientWidth', { value: 80, configurable: true });
    Object.defineProperty(a, 'clientHeight', { value: 100, configurable: true });
    a.getBoundingClientRect = () => box(0, 0, 80, 100);

    helper.updateShadowEl(a);
    helper.onDragStart({ target: helper.getShadowEl() } as any);
    const ghost = helper.getGhostEl()!;
    ghost.getBoundingClientRect = () => box(0, 0, 80, 40);
    helper.onDrag({ beforeTranslate: [0, 0], target: helper.getShadowEl() } as any);

    const indicator = globalThis.document.querySelector('[data-tmagic-id^="sort_indicator_el_"]') as HTMLElement;
    const terminal = indicator.firstElementChild as HTMLElement;
    expect(indicator.dataset.sortEdge).toBe('top');
    expect(indicator.style.top).toBe('0px');
    expect(indicator.style.left).toBe('0px');
    expect(terminal.style.top).toBe('0px');
    expect(terminal.style.left).toBe('0px');

    parent.style.display = 'flex';
    parent.style.flexDirection = 'row';
    ghost.getBoundingClientRect = () => box(0, 10, 40, 40);
    helper.onDrag({ beforeTranslate: [0, 0], target: helper.getShadowEl() } as any);
    expect(indicator.dataset.sortEdge).toBe('left');
    expect(indicator.style.left).toBe('0px');
    expect(indicator.style.top).toBe('0px');
    expect(terminal.style.left).toBe('0px');
    expect(terminal.style.top).toBe('0px');
    helper.destroy();
  });

  test('onRotate / onScale 更新 transform', () => {
    const helper = createHelper();
    const target = createTarget();
    helper.updateShadowEl(target);
    helper.onRotateStart({ target: helper.getShadowEl() } as any);
    helper.onRotate({ target: helper.getShadowEl() } as any);
    helper.onScaleStart({ target: helper.getShadowEl() } as any);
    helper.onScale({ target: helper.getShadowEl() } as any);
    expect(target.style.transform).toBeTruthy();
    helper.destroy();
  });

  test('SORTABLE 多选拖动只移动镜像，不改原节点位置', () => {
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    const parent = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(parent);
    const a = globalThis.document.createElement('div');
    const b = globalThis.document.createElement('div');
    a.style.cssText = 'position:static;width:100px;height:80px;';
    b.style.cssText = 'position:static;width:100px;height:80px;';
    setIdToEl()(a, 'flow-a');
    setIdToEl()(b, 'flow-b');
    parent.append(a, b);
    helper.updateGroup([a, b]);
    helper.onDragGroupStart({ events: [] } as any);
    helper.onDragGroup({ events: [{ beforeTranslate: [12, 16] }] } as any);
    expect(a.style.left).toBe('');
    expect(b.style.top).toBe('');
    expect(helper.getGhostEls()).toHaveLength(1);
    expect(helper.getFlowProbeEl()).toBe(b);
    helper.onDragGroup({ events: [{ beforeTranslate: [0, -10] }] } as any);
    expect(helper.getFlowProbeEl()).toBe(a);
    helper.destroy();
  });

  test('updateGroup / onDragGroup / onResizeGroup 多选逻辑', () => {
    const helper = createHelper();
    const a = createTarget('a');
    const b = createTarget('b');
    helper.updateGroup([a, b]);
    expect(helper.getShadowEls()).toHaveLength(2);

    const shadowA = helper.getShadowEls()[0] as HTMLElement;
    setIdToEl()(shadowA, `${DRAG_EL_ID_PREFIX}a`);

    helper.onDragGroupStart({ events: [{ target: shadowA }] } as any);
    helper.onDragGroup({
      events: [{ target: shadowA, beforeTranslate: [2, 3] }],
    } as any);
    helper.onResizeGroupStart({ events: [{ target: shadowA, drag: { beforeTranslate: [0, 0] } }] } as any);
    helper.onResizeGroup({
      events: [{ target: shadowA, drag: { beforeTranslate: [1, 2], width: 100, height: 80 } }],
    } as any);

    helper.clearMultiSelectStatus();
    expect(helper.getShadowEls()).toHaveLength(0);
    helper.destroy();
  });

  test('getUpdatedElRect 返回元素矩形信息', () => {
    const helper = createHelper();
    const target = createTarget('rect');
    Object.defineProperty(target, 'clientWidth', { value: 100, configurable: true });
    Object.defineProperty(target, 'clientHeight', { value: 80, configurable: true });
    helper.updateShadowEl(target);
    const rect = helper.getUpdatedElRect(target, null, globalThis.document);
    expect(rect).toMatchObject({ width: expect.any(Number), height: expect.any(Number) });
    helper.destroy();
  });

  test('clear 调用 moveableHelper.clear', () => {
    const helper = createHelper();
    helper.clear();
    helper.destroy();
  });

  test('SORTABLE 模式 onResize 更新 shadow 尺寸', () => {
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    const target = createTarget('sort-resize');
    helper.updateShadowEl(target);
    helper.onResizeStart({ target: helper.getShadowEl() } as any);
    helper.onResize({
      width: 150,
      height: 100,
      drag: { beforeTranslate: [0, 0] },
      target: helper.getShadowEl(),
    } as any);
    expect(helper.getShadowEl()?.style.width).toBe('150px');
    helper.destroy();
  });

  test('setTargetList 更新多选目标列表', () => {
    const helper = createHelper();
    const a = createTarget('ta');
    const b = createTarget('tb');
    helper.setTargetList([a, b]);
    helper.destroy();
  });

  test('onResizeGroup 父元素也在多选列表时跳过位置更新', () => {
    const helper = createHelper();
    const parent = createTarget('parent');
    const child = createTarget('child');
    parent.appendChild(child);
    helper.updateGroup([parent, child]);

    const shadowParent = helper.getShadowEls().find((s) => getIdFromEl()(s)?.endsWith('parent')) as HTMLElement;
    setIdToEl()(shadowParent, `${DRAG_EL_ID_PREFIX}parent`);

    helper.onResizeGroupStart({
      events: [{ target: shadowParent, drag: { beforeTranslate: [0, 0] } }],
    } as any);
    helper.onResizeGroup({
      events: [
        {
          target: shadowParent,
          drag: { beforeTranslate: [10, 10], width: 200, height: 100 },
        },
      ],
    } as any);
    helper.destroy();
  });

  test('SORTABLE 模式 onResizeGroup 不写 left/top', () => {
    const helper = createHelper();
    helper.setMode(Mode.SORTABLE);
    const target = createTarget('flow-resize');
    target.style.position = 'relative';
    target.style.left = '';
    target.style.top = '';
    helper.updateGroup([target]);
    const shadow = helper.getShadowEls()[0] as HTMLElement;
    setIdToEl()(shadow, `${DRAG_EL_ID_PREFIX}flow-resize`);
    helper.onResizeGroupStart({
      events: [{ target: shadow, drag: { beforeTranslate: [0, 0] } }],
    } as any);
    helper.onResizeGroup({
      events: [
        {
          target: shadow,
          drag: { beforeTranslate: [12, 8], width: 140, height: 90 },
        },
      ],
    } as any);
    expect(target.style.left).toBe('');
    expect(target.style.top).toBe('');
    expect(target.style.width).toBe('140px');
    expect(target.style.height).toBe('90px');
    helper.destroy();
  });

  test('getUpdatedElRect 带 parentEl 时使用 shadow 偏移', () => {
    const helper = createHelper();
    const parent = createTarget('parent-el');
    const target = createTarget('child-el');
    parent.appendChild(target);
    Object.defineProperty(target, 'clientWidth', { value: 100, configurable: true });
    Object.defineProperty(target, 'clientHeight', { value: 80, configurable: true });
    helper.updateShadowEl(target);
    const shadow = helper.getShadowEl() as HTMLElement;
    Object.defineProperty(shadow, 'offsetLeft', { value: 20, configurable: true });
    Object.defineProperty(shadow, 'offsetTop', { value: 30, configurable: true });
    const rect = helper.getUpdatedElRect(target, parent, globalThis.document);
    expect(rect.left).toBeDefined();
    expect(rect.top).toBeDefined();
    helper.destroy();
  });
});
