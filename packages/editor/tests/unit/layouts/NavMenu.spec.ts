/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';

import NavMenu from '@editor/layouts/NavMenu.vue';
import NavMenuColumn from '@editor/layouts/NavMenuColumn.vue';

const editorService = {
  get: vi.fn(),
  remove: vi.fn(),
  undo: vi.fn(),
  redo: vi.fn(),
};
const historyService = { state: { steps: {} }, canUndo: vi.fn(() => true), canRedo: vi.fn(() => true) };
const uiService = {
  get: vi.fn(),
  set: vi.fn(),
  zoom: vi.fn(),
  calcZoom: vi.fn(async () => 0.5),
};
vi.mock('@editor/hooks/use-services', () => ({
  useServices: () => ({ editorService, historyService, uiService }),
}));

vi.mock('@editor/components/ToolButton.vue', () => ({
  default: defineComponent({
    name: 'ToolButton',
    props: ['data'],
    setup(props, { expose }) {
      const rootEl = ref<HTMLElement | null>(null);
      expose({ getElRef: () => rootEl });
      return () =>
        h(
          'button',
          {
            ref: rootEl,
            class: ['tool-btn', (props.data as any).className],
            onClick: () => (props.data as any).handler?.(),
          },
          (props.data as any).type === 'text' ? (props.data as any).text : '',
        );
    },
  }),
}));

class FakeResizeObserver {
  cb: any;
  constructor(cb: any) {
    this.cb = cb;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = FakeResizeObserver;

beforeEach(() => {
  vi.clearAllMocks();
  uiService.get.mockImplementation((k: string) => {
    if (k === 'centerColumnRect') return { left: 0, width: 0 };
    if (k === 'zoom') return 1;
    if (k === 'showGuides') return true;
    if (k === 'hasGuides') return true;
    if (k === 'showRule') return true;
    return null;
  });
  editorService.get.mockReturnValue({ id: 'n1', type: 'text' });
});

describe('NavMenu', () => {
  test('支持 string 配置生成按钮', () => {
    const wrapper = mount(NavMenu, {
      props: {
        data: {
          left: ['delete', 'undo', 'redo'],
          center: ['/'],
          right: ['rule', 'guides'],
        },
      } as any,
    });
    expect(wrapper.findAll('.delete').length).toBe(1);
    expect(wrapper.findAll('.undo').length).toBe(1);
    expect(wrapper.findAll('.redo').length).toBe(1);
    expect(wrapper.findAll('.rule').length).toBe(1);
    expect(wrapper.findAll('.guides').length).toBe(1);
  });

  test('zoom 配置生成多个按钮和文本', () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['zoom'] } } as any });
    expect(wrapper.findAll('.zoom-out').length).toBe(1);
    expect(wrapper.findAll('.zoom-in').length).toBe(1);
    expect(wrapper.findAll('.scale-to-original').length).toBe(1);
    expect(wrapper.findAll('.scale-to-fit').length).toBe(1);
    expect(wrapper.text()).toContain('100%');
  });

  test('delete 按钮触发 editorService.remove', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['delete'] } } as any });
    await wrapper.find('.delete').trigger('click');
    expect(editorService.remove).toHaveBeenCalled();
  });

  test('undo 按钮触发 editorService.undo', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['undo'] } } as any });
    await wrapper.find('.undo').trigger('click');
    expect(editorService.undo).toHaveBeenCalled();
  });

  test('redo 按钮触发 editorService.redo', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['redo'] } } as any });
    await wrapper.find('.redo').trigger('click');
    expect(editorService.redo).toHaveBeenCalled();
  });

  test('zoom-in/out 触发 uiService.zoom', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['zoom'] } } as any });
    await wrapper.find('.zoom-in').trigger('click');
    expect(uiService.zoom).toHaveBeenCalledWith(0.1);
    await wrapper.find('.zoom-out').trigger('click');
    expect(uiService.zoom).toHaveBeenCalledWith(-0.1);
  });

  test('scale-to-original 触发 uiService.set zoom 1', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['zoom'] } } as any });
    await wrapper.find('.scale-to-original').trigger('click');
    expect(uiService.set).toHaveBeenCalledWith('zoom', 1);
  });

  test('scale-to-fit 触发 calcZoom', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['zoom'] } } as any });
    await wrapper.find('.scale-to-fit').trigger('click');
    await new Promise((r) => setTimeout(r, 0));
    expect(uiService.calcZoom).toHaveBeenCalled();
  });

  test('rule 切换 showRule', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['rule'] } } as any });
    await wrapper.find('.rule').trigger('click');
    expect(uiService.set).toHaveBeenCalledWith('showRule', false);
  });

  test('guides 切换 showGuides', async () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['guides'] } } as any });
    await wrapper.find('.guides').trigger('click');
    expect(uiService.set).toHaveBeenCalledWith('showGuides', false);
  });

  test('hasGuides 为 false 时不渲染 guides 按钮', () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'hasGuides') return false;
      if (k === 'zoom') return 1;
      return null;
    });
    const wrapper = mount(NavMenu, { props: { data: { left: ['guides'] } } as any });
    expect(wrapper.find('.guides').exists()).toBe(false);
  });

  test('对象配置直接传递', () => {
    const wrapper = mount(NavMenu, {
      props: { data: { left: [{ type: 'button', className: 'custom', text: 'A' }] } } as any,
    });
    expect(wrapper.find('.custom').exists()).toBe(true);
  });

  test('未知字符串生成 text 配置', () => {
    const wrapper = mount(NavMenu, { props: { data: { left: ['xxxxx'] } } as any });
    expect(wrapper.text()).toContain('xxxxx');
  });

  test('画布列未实测时菜单在 nav 内居中', async () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'centerColumnRect') return { left: 0, width: 0 };
      if (k === 'frameworkRect') return { width: 1000, height: 600, left: 0, top: 0 };
      if (k === 'zoom') return 1;
      if (k === 'showGuides') return true;
      if (k === 'hasGuides') return true;
      if (k === 'showRule') return true;
      return null;
    });

    const wrapper = mount(NavMenu, {
      props: { data: { left: ['undo'], center: ['/'], right: ['rule'] } } as any,
    });
    const columns = wrapper.findAllComponents(NavMenuColumn as any);
    columns[0].vm.$emit('content-width', 130);
    columns[1].vm.$emit('content-width', 350);
    columns[2].vm.$emit('content-width', 290);
    await nextTick();

    expect(wrapper.find('.menu-left').attributes('style')).toContain('width: 325px');
    expect(wrapper.find('.menu-right').attributes('style')).toContain('width: 325px');
    expect(wrapper.find('.menu-center').attributes('style')).toContain('width: 350px');
  });

  test('中间列中心对齐实测画布列中心', async () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'navMenuRect') return { left: 20, top: 0, width: 1000, height: 35 };
      // 画布列中心 x = 220 + 400 / 2 = 420，相对 nav 左边缘偏移 400
      if (k === 'centerColumnRect') return { left: 220, width: 400 };
      if (k === 'zoom') return 1;
      return null;
    });

    const wrapper = mount(NavMenu, {
      props: { data: { left: ['undo'], center: ['/'], right: ['rule'] } } as any,
    });
    const columns = wrapper.findAllComponents(NavMenuColumn as any);
    columns[0].vm.$emit('content-width', 130);
    columns[1].vm.$emit('content-width', 350);
    columns[2].vm.$emit('content-width', 290);
    await nextTick();

    // 400 - 350 / 2 = 225，剩余 650 - 225 = 425 给右列
    expect(wrapper.find('.menu-left').attributes('style')).toContain('width: 225px');
    expect(wrapper.find('.menu-center').attributes('style')).toContain('width: 350px');
    expect(wrapper.find('.menu-right').attributes('style')).toContain('width: 425px');
  });

  test('画布列中心贴近 nav 边缘时左右列夹紧到 0', async () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'navMenuRect') return { left: 0, top: 0, width: 1000, height: 35 };
      if (k === 'centerColumnRect') return { left: 0, width: 100 };
      if (k === 'zoom') return 1;
      return null;
    });

    const leftEdge = mount(NavMenu, {
      props: { data: { left: ['undo'], center: ['/'], right: ['rule'] } } as any,
    });
    const leftColumns = leftEdge.findAllComponents(NavMenuColumn as any);
    leftColumns[0].vm.$emit('content-width', 130);
    leftColumns[1].vm.$emit('content-width', 350);
    leftColumns[2].vm.$emit('content-width', 290);
    await nextTick();

    // 画布中心偏移 50，中间列需要 350 宽，左列夹到 0
    expect(leftEdge.find('.menu-left').attributes('style')).toContain('width: 0px');
    expect(leftEdge.find('.menu-right').attributes('style')).toContain('width: 650px');

    uiService.get.mockImplementation((k: string) => {
      if (k === 'navMenuRect') return { left: 0, top: 0, width: 1000, height: 35 };
      if (k === 'centerColumnRect') return { left: 900, width: 100 };
      if (k === 'zoom') return 1;
      return null;
    });

    const rightEdge = mount(NavMenu, {
      props: { data: { left: ['undo'], center: ['/'], right: ['rule'] } } as any,
    });
    const rightColumns = rightEdge.findAllComponents(NavMenuColumn as any);
    rightColumns[0].vm.$emit('content-width', 130);
    rightColumns[1].vm.$emit('content-width', 350);
    rightColumns[2].vm.$emit('content-width', 290);
    await nextTick();

    // 画布中心偏移 950，左列夹到 side（650），右列归零
    expect(rightEdge.find('.menu-left').attributes('style')).toContain('width: 650px');
    expect(rightEdge.find('.menu-right').attributes('style')).toContain('width: 0px');
  });

  test('内容宽度超出 nav 时等比收缩且三列之和等于 nav 宽度', async () => {
    uiService.get.mockImplementation((k: string) => {
      if (k === 'navMenuRect') return { left: 0, top: 0, width: 1000, height: 35 };
      if (k === 'centerColumnRect') return { left: 0, width: 1000 };
      if (k === 'zoom') return 1;
      return null;
    });

    const wrapper = mount(NavMenu, {
      props: { data: { left: ['undo'], center: ['/'], right: ['rule'] } } as any,
    });
    const columns = wrapper.findAllComponents(NavMenuColumn as any);
    columns[0].vm.$emit('content-width', 400);
    columns[1].vm.$emit('content-width', 400);
    columns[2].vm.$emit('content-width', 400);
    await nextTick();

    const getWidth = (selector: string) => {
      const style = wrapper.find(selector).attributes('style') || '';
      return parseFloat(style.match(/width:\s*([\d.]+)px/)?.[1] || '0');
    };

    const left = getWidth('.menu-left');
    const center = getWidth('.menu-center');
    const right = getWidth('.menu-right');

    expect(center).toBeCloseTo(1000 / 3, 2);
    expect(left + center + right).toBeCloseTo(1000, 2);
  });
});
