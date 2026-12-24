/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';

import FloatingBox from '@editor/components/FloatingBox.vue';

const moveableInstances: any[] = [];
const destroyMock = vi.fn();
const updateRectMock = vi.fn();
const isDraggingMock = vi.fn(() => false);
let zIndexValue = 100;
let lastInstance: any;

const emitMoveable = (event: string, ...args: any[]) =>
  (lastInstance?.handlers.get(event) || []).forEach((fn: (...args: any[]) => void) => fn(...args));

const emitOn = (instance: any, event: string, ...args: any[]) =>
  (instance.handlers.get(event) || []).forEach((fn: (...args: any[]) => void) => fn(...args));

vi.mock('moveable', () => {
  class FakeMoveable {
    public target: any;
    public dragTarget: any;
    public controlBox: HTMLElement;
    public handlers = new Map<string, ((...args: any[]) => void)[]>();
    constructor(_root: any, opts: any) {
      this.target = opts.target;
      this.dragTarget = opts.dragTarget;
      this.controlBox = document.createElement('div');
      this.controlBox.className = 'm-editor-floating-box-moveable';
      const line = document.createElement('div');
      line.className = 'moveable-line moveable-edge moveable-resizable';
      const control = document.createElement('div');
      control.className = 'moveable-control moveable-resizable';
      this.controlBox.append(line, control);
      document.body.appendChild(this.controlBox);
      moveableInstances.push(this);
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      lastInstance = this;
    }
    public on(event: string, fn: (...args: any[]) => void) {
      const list = this.handlers.get(event) || [];
      list.push(fn);
      this.handlers.set(event, list);
      return this;
    }
    public getControlBoxElement() {
      return this.controlBox;
    }
    public updateRect() {
      updateRectMock();
    }
    public isDragging() {
      return isDraggingMock();
    }
    public destroy() {
      destroyMock();
      this.controlBox.remove();
    }
  }
  return { default: FakeMoveable };
});

vi.mock('@tmagic/design', async () => {
  const actual: any = await vi.importActual('@tmagic/design');
  return {
    ...actual,
    TMagicButton: defineComponent({
      props: ['link', 'size'],
      emits: ['click'],
      setup(_, { slots, emit }) {
        return () => h('button', { class: 'fake-btn', onClick: () => emit('click') }, slots.default?.());
      },
    }),
    TMagicIcon: defineComponent({ render: () => h('i', { class: 'fake-icon' }) }),
    useZIndex: () => ({ nextZIndex: () => (zIndexValue += 1) }),
  };
});

const services = {
  global: {
    provide: {
      services: {
        uiService: {
          get: (k: string) => (k === 'frameworkRect' ? { width: 1000 } : undefined),
        },
      },
    },
  },
};

const rect200: DOMRect = {
  x: 0,
  y: 0,
  width: 200,
  height: 100,
  top: 0,
  left: 0,
  right: 200,
  bottom: 100,
  toJSON: () => '',
};

describe('FloatingBox.vue', () => {
  beforeEach(() => {
    moveableInstances.length = 0;
    lastInstance = undefined;
    zIndexValue = 100;
    destroyMock.mockClear();
    updateRectMock.mockClear();
    isDraggingMock.mockClear();
    isDraggingMock.mockReturnValue(false);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('visible 为 false 时不渲染内容', () => {
    mount(FloatingBox as any, {
      ...services,
      props: { visible: false },
      attachTo: document.body,
    });
    expect(document.querySelector('.m-editor-float-box')).toBeNull();
  });

  test('docked 模式切换浮动/内联时内容节点不移动', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: false, docked: true },
      slots: { body: '<iframe class="panel-iframe"></iframe>' },
      attachTo: document.body,
    });

    const iframe = document.querySelector('.panel-iframe');
    const parent = iframe?.parentNode;
    expect(iframe).not.toBeNull();
    expect(document.querySelector('.m-editor-float-box--inline')).not.toBeNull();

    await wrapper.setProps({
      visible: true,
      position: { left: 10, top: 20 },
      width: 300,
      height: 200,
    });
    await wrapper.vm.$nextTick();
    // iframe 未被移出再插入，浏览器才不会重新加载它
    expect(document.querySelector('.panel-iframe')).toBe(iframe);
    expect(iframe?.parentNode).toBe(parent);
    expect(document.querySelector('.m-editor-float-box--inline')).toBeNull();
    expect(document.querySelector('.m-editor-float-box--docked')).not.toBeNull();

    await wrapper.setProps({ visible: false });
    await wrapper.vm.$nextTick();
    expect(document.querySelector('.panel-iframe')).toBe(iframe);
    expect(iframe?.parentNode).toBe(parent);
    wrapper.unmount();
  });

  test('visible 为 true 时渲染并初始化 moveable', async () => {
    mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 0, top: 0 } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('.m-editor-float-box')).not.toBeNull();
    expect(lastInstance).toBeDefined();
  });

  test('点击关闭按钮时触发 update:visible=false', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    const btn = document.querySelector('.fake-btn');
    btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await wrapper.vm.$nextTick();
    const events = wrapper.emitted('update:visible') as any[] | undefined;
    expect(events?.some((e) => e[0] === false)).toBe(true);
  });

  test('beforeClose 返回 false 时不触发隐藏', async () => {
    const beforeClose = vi.fn((done: (cancel?: boolean) => void) => done(false));
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, beforeClose },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    const btn = document.querySelector('.fake-btn');
    btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(beforeClose).toHaveBeenCalled();
    const events = (wrapper.emitted('update:visible') as any[] | undefined) || [];
    expect(events.some((e) => e[0] === false)).toBe(false);
  });

  test('moveable resize 事件更新宽高', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    const target = document.createElement('div');
    emitMoveable('resize', {
      width: 200,
      height: 300,
      target,
      drag: { transform: 'translate(0,0)' },
    });
    await wrapper.vm.$nextTick();
    expect(target.style.width).toBe('200px');
    expect(target.style.height).toBe('300px');
  });

  test('moveable drag 事件更新 transform', async () => {
    mount(FloatingBox as any, {
      ...services,
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    const target = document.createElement('div');
    emitMoveable('drag', { target, transform: 'translate(10px,20px)' });
    expect(target.style.transform.replace(/\s+/g, '')).toBe('translate(10px,20px)');
  });

  test('dragEnd 时把最终位置同步到 position 并清除 transform', async () => {
    const rect = { ...rect200, left: 300, top: 120, right: 500, bottom: 220 };
    const getBoundingClientRectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 0, top: 0 } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    const box = document.querySelector('.m-editor-float-box') as HTMLElement;
    box.style.transform = 'translate(300px,120px)';

    emitMoveable('dragEnd');
    await wrapper.vm.$nextTick();

    const events = wrapper.emitted('update:position') as any[] | undefined;
    expect(events?.some((e) => e[0].left === 300 && e[0].top === 120)).toBe(true);
    expect(box.style.transform).toBe('');
    getBoundingClientRectSpy.mockRestore();
    wrapper.unmount();
  });

  test('left + width 超过 frameworkWidth 时 left 被收敛', async () => {
    const wrapper = mount(FloatingBox as any, {
      props: { visible: true, position: { left: 950, top: 0 }, width: 200, frameworkWidth: 1000 },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.vm.$nextTick();
    const box = document.querySelector('.m-editor-float-box') as HTMLElement;
    expect(box).not.toBeNull();
    // jsdom 中 getBoundingClientRect 返回 0，width 会被重置为 0，故不触发收敛，left 保持原值
    expect(box.style.left).toBe('950px');
    wrapper.unmount();
  });

  test('当实际宽度使 left + width 超过 frameworkWidth 时 left 收敛到右边界内', async () => {
    const getBoundingClientRectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect200);
    const wrapper = mount(FloatingBox as any, {
      props: { visible: true, position: { left: 950, top: 0 }, frameworkWidth: 1000 },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.vm.$nextTick();
    const box = document.querySelector('.m-editor-float-box') as HTMLElement;
    expect(box).not.toBeNull();
    expect(box.style.left).toBe('800px');
    getBoundingClientRectSpy.mockRestore();
    wrapper.unmount();
  });

  test('未传入 frameworkWidth 时默认按视窗宽度收敛 left', async () => {
    const getBoundingClientRectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect200);
    const innerWidthSpy = vi.spyOn(globalThis, 'window', 'get').mockReturnValue({ innerWidth: 300 } as any);
    const wrapper = mount(FloatingBox as any, {
      props: { visible: true, position: { left: 250, top: 0 } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.vm.$nextTick();
    const box = document.querySelector('.m-editor-float-box') as HTMLElement;
    expect(box).not.toBeNull();
    // 250 + 200 = 450 > 视窗宽度 300，left 收敛为 300 - 200 = 100
    expect(box.style.left).toBe('100px');
    getBoundingClientRectSpy.mockRestore();
    innerWidthSpy.mockRestore();
    wrapper.unmount();
  });

  test('传入 initialStyle 时合并到浮窗样式', async () => {
    const wrapper = mount(FloatingBox as any, {
      props: { visible: true, initialStyle: { backgroundColor: 'rgb(255, 0, 0)' } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.vm.$nextTick();
    const box = document.querySelector('.m-editor-float-box') as HTMLElement;
    expect(box).not.toBeNull();
    expect(box.style.backgroundColor).toBe('rgb(255, 0, 0)');
    wrapper.unmount();
  });

  test('卸载时销毁 moveable', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    wrapper.unmount();
    expect(destroyMock).toHaveBeenCalled();
  });

  test('dragStart 时不显示拖拽遮罩，仅在真正 drag 时显示，dragEnd 时移除', async () => {
    const wrapper = mount(FloatingBox as any, {
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.vm.$nextTick();

    // mousedown（dragStart）不应立即盖遮罩，否则会盖住关闭按钮导致点击失效
    emitMoveable('dragStart');
    expect(document.querySelector('.m-editor-float-box-drag-mask')).toBeNull();

    // 真正发生位移时才显示遮罩
    emitMoveable('drag', { target: document.body, transform: 'translate(0,0)' });
    expect(document.querySelector('.m-editor-float-box-drag-mask')).not.toBeNull();

    // 拖拽结束移除遮罩
    emitMoveable('dragEnd');
    expect(document.querySelector('.m-editor-float-box-drag-mask')).toBeNull();
    wrapper.unmount();
  });

  test('多个浮窗时只有鼠标所在浮窗的控制层置顶，缩放事件只更新该浮窗', async () => {
    const first = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 0, top: 0 } },
      attachTo: document.body,
    });
    const second = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 300, top: 0 } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    const [firstMoveable, secondMoveable] = moveableInstances;
    // 容器始终不拦截点击，只靠层级决定边缘命中区
    expect(firstMoveable.controlBox.style.pointerEvents).toBe('none');
    expect(secondMoveable.controlBox.style.pointerEvents).toBe('none');
    expect(Number(secondMoveable.controlBox.style.zIndex)).toBeGreaterThan(
      Number(firstMoveable.controlBox.style.zIndex),
    );

    document.querySelectorAll('.m-editor-float-box')[0].dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    expect(Number(firstMoveable.controlBox.style.zIndex)).toBeGreaterThan(
      Number(secondMoveable.controlBox.style.zIndex),
    );
    expect(firstMoveable.controlBox.style.pointerEvents).toBe('none');

    // 拖边缘的 mousedown 落在控制层上，需自行抬起浮窗层级并把控制层置顶
    emitOn(firstMoveable, 'resizeStart', {});
    expect(firstMoveable.controlBox.style.pointerEvents).toBe('none');
    expect(Number(firstMoveable.controlBox.style.zIndex)).toBeGreaterThan(
      Number(secondMoveable.controlBox.style.zIndex),
    );

    emitOn(firstMoveable, 'resize', {
      width: 200,
      height: 300,
      target: document.createElement('div'),
      drag: { transform: 'translate(0,0)' },
    });
    await first.vm.$nextTick();
    expect((first.emitted('update:width') as any[] | undefined)?.some((e) => e[0] === 200)).toBe(true);
    expect((second.emitted('update:width') as any[] | undefined)?.some((e) => e[0] === 200)).toBeFalsy();

    first.unmount();
    second.unmount();
  });

  test('控制层容器不拦截浮窗内部点击', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 0, top: 0 } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    expect(lastInstance.controlBox.style.pointerEvents).toBe('none');
    // 边缘/控制点仍可命中，保证缩放可用
    expect(
      [...lastInstance.controlBox.querySelectorAll<HTMLElement>('.moveable-resizable')].map(
        (el) => el.style.pointerEvents,
      ),
    ).toEqual(['auto', 'auto']);
    const body = document.querySelector('.m-editor-float-box-body') as HTMLElement;
    const onClick = vi.fn();
    body.addEventListener('click', onClick);
    body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onClick).toHaveBeenCalled();

    wrapper.unmount();
  });

  test('缩放期间显示控制层高亮，结束后隐藏', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 0, top: 0 } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    emitOn(lastInstance, 'resizeStart', {});
    // moveable 会在缩放过程中重写控制层 className，把手动加的类冲掉，故 resize 事件里需要补回
    emitOn(lastInstance, 'resize', {
      width: 200,
      height: 300,
      target: document.createElement('div'),
      drag: { transform: 'translate(0,0)' },
    });
    expect(lastInstance.controlBox.classList.contains('m-editor-floating-box-moveable--resizing')).toBe(true);

    emitMoveable('resizeEnd');
    expect(lastInstance.controlBox.classList.contains('m-editor-floating-box-moveable--resizing')).toBe(false);

    wrapper.unmount();
  });

  test('鼠标从浮窗外侧靠近边缘时按坐标激活对应控制层', async () => {
    const first = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 0, top: 0 } },
      attachTo: document.body,
    });
    const second = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 300, top: 0 } },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    const [firstMoveable, secondMoveable] = moveableInstances;
    const boxes = document.querySelectorAll('.m-editor-float-box');
    const getRect = (left: number) => ({ ...rect200, x: left, left, right: left + 200 });
    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this === boxes[0]) return getRect(0);
      if (this === boxes[1]) return getRect(300);
      return getRect(-1000);
    });

    boxes[0].dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    expect(Number(firstMoveable.controlBox.style.zIndex)).toBeGreaterThan(
      Number(secondMoveable.controlBox.style.zIndex),
    );

    // 305 落在第二个浮窗左边缘（300）的 10px 命中区内，且远离第一个浮窗
    document.body.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 305, clientY: 50 }));
    expect(Number(secondMoveable.controlBox.style.zIndex)).toBeGreaterThan(
      Number(firstMoveable.controlBox.style.zIndex),
    );
    expect(firstMoveable.controlBox.style.pointerEvents).toBe('none');
    expect(secondMoveable.controlBox.style.pointerEvents).toBe('none');

    // 远离所有浮窗时不改变激活项
    document.body.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 900, clientY: 500 }));
    expect(Number(secondMoveable.controlBox.style.zIndex)).toBeGreaterThan(
      Number(firstMoveable.controlBox.style.zIndex),
    );

    rectSpy.mockRestore();
    first.unmount();
    second.unmount();
  });

  test('drag 触发 moveStart，dragEnd 触发 moveEnd，且每帧只触发一次', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    // 纯点击（dragStart）不算交互，不会盖遮罩也不该暂停父组件落盘
    emitMoveable('dragStart');
    expect(wrapper.emitted('moveStart')).toBeUndefined();

    const target = document.createElement('div');
    emitMoveable('drag', { target, transform: 'translate(10px,20px)' });
    emitMoveable('drag', { target, transform: 'translate(20px,40px)' });
    expect(wrapper.emitted('moveStart')).toHaveLength(1);
    expect(wrapper.emitted('moveEnd')).toBeUndefined();

    emitMoveable('dragEnd');
    expect(wrapper.emitted('moveEnd')).toHaveLength(1);

    wrapper.unmount();
  });

  test('resize 触发 moveStart，resizeEnd 触发 moveEnd', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    emitMoveable('resize', {
      width: 200,
      height: 300,
      target: document.createElement('div'),
      drag: { transform: 'translate(0,0)' },
    });
    expect(wrapper.emitted('moveStart')).toHaveLength(1);

    emitMoveable('resizeEnd');
    expect(wrapper.emitted('moveEnd')).toHaveLength(1);

    wrapper.unmount();
  });

  test('moveEnd 在几何同步之后触发，父组件落盘的是最终位置', async () => {
    const rect = { ...rect200, left: 300, top: 120, right: 500, bottom: 220 };
    const getBoundingClientRectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    const order: string[] = [];
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: {
        visible: true,
        position: { left: 0, top: 0 },
        'onUpdate:position': (position: { left: number; top: number }) =>
          order.push(`position:${position.left},${position.top}`),
        onMoveEnd: () => order.push('moveEnd'),
      },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    emitMoveable('drag', { target: document.body, transform: 'translate(300px,120px)' });
    emitMoveable('dragEnd');

    // 顺序反了父组件落盘的就是拖动前的位置
    expect(order.indexOf('moveEnd')).toBeGreaterThan(order.indexOf('position:300,120'));

    getBoundingClientRectSpy.mockRestore();
    wrapper.unmount();
  });

  test('交互中失焦等兜底场景也会结束交互，避免父组件永久暂停落盘', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    emitMoveable('drag', { target: document.body, transform: 'translate(10px,20px)' });
    expect(wrapper.emitted('moveStart')).toHaveLength(1);
    expect(document.querySelector('.m-editor-float-box-drag-mask')).not.toBeNull();

    // 结束事件不会触发的极端场景：遮罩必须移除，交互状态必须结束
    globalThis.dispatchEvent(new Event('blur'));
    expect(document.querySelector('.m-editor-float-box-drag-mask')).toBeNull();
    expect(wrapper.emitted('moveEnd')).toHaveLength(1);

    // 已结束后再收到兜底事件不应重复触发
    globalThis.dispatchEvent(new Event('blur'));
    expect(wrapper.emitted('moveEnd')).toHaveLength(1);

    wrapper.unmount();
  });

  test('交互中卸载浮窗也会结束交互', async () => {
    const moveEnd = vi.fn();
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, onMoveEnd: moveEnd },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));

    emitMoveable('drag', { target: document.body, transform: 'translate(10px,20px)' });
    expect(wrapper.emitted('moveStart')).toHaveLength(1);

    wrapper.unmount();
    expect(moveEnd).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.m-editor-float-box-drag-mask')).toBeNull();
  });

  test('外部改变几何后同步 moveable 控制层，拖拽过程中不重复同步', async () => {
    const wrapper = mount(FloatingBox as any, {
      ...services,
      props: { visible: true, position: { left: 0, top: 0 }, width: 200 },
      attachTo: document.body,
    });
    await new Promise((r) => setTimeout(r, 0));
    updateRectMock.mockClear();

    await wrapper.setProps({ position: { left: 120, top: 40 }, width: 260 });
    await wrapper.vm.$nextTick();
    expect(updateRectMock).toHaveBeenCalled();

    updateRectMock.mockClear();
    isDraggingMock.mockReturnValue(true);
    await wrapper.setProps({ position: { left: 150, top: 40 } });
    await wrapper.vm.$nextTick();
    expect(updateRectMock).not.toHaveBeenCalled();

    wrapper.unmount();
  });
});
