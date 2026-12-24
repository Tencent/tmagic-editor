/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import { mount } from '@vue/test-utils';

import SplitView from '@editor/components/SplitView.vue';

vi.mock('gesto', () => {
  class FakeGesto {
    public on() {
      return this;
    }
    public unset() {}
    public off() {}
  }
  return { default: FakeGesto };
});

globalThis.ResizeObserver =
  globalThis.ResizeObserver ||
  (class {
    public disconnect = vi.fn();
    public observe = vi.fn();
    public unobserve = vi.fn();
  } as any);

describe('SplitView.vue', () => {
  test('指定 width 时通过 watchEffect 计算 center 并 emit change', async () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200 },
      slots: {
        left: '<div class="l">L</div>',
        center: '<div class="c">C</div>',
        right: '<div class="r">R</div>',
      },
    });
    expect(wrapper.find('.m-editor-layout').exists()).toBe(true);
    expect(wrapper.find('.m-editor-layout-left').exists()).toBe(true);
    expect(wrapper.find('.m-editor-layout-right').exists()).toBe(true);
    expect(wrapper.find('.m-editor-layout-center').exists()).toBe(true);

    const events = wrapper.emitted('change');
    expect(events).toBeTruthy();
    expect((events as any[])[0][0]).toEqual(expect.objectContaining({ left: 200, center: 600, right: 200 }));
  });

  test('未提供 width 时使用 ResizeObserver 监听', () => {
    const wrapper = mount(SplitView as any, {
      props: { left: 100, right: 100 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    expect(wrapper.find('.m-editor-layout').exists()).toBe(true);
  });

  test('未提供 left 时不渲染左侧栏', () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 800, right: 100 },
      slots: { right: '<div>R</div>', center: '<div>C</div>' },
    });
    expect(wrapper.find('.m-editor-layout-left').exists()).toBe(false);
  });

  test('未提供 right 时不渲染右侧栏', () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 800, left: 100 },
      slots: { left: '<div>L</div>', center: '<div>C</div>' },
    });
    expect(wrapper.find('.m-editor-layout-right').exists()).toBe(false);
  });

  test('左右列宽度为 0 时隐藏列与分隔条但保留 slot 实例', async () => {
    let setupCount = 0;
    const leftSlot = defineComponent({
      setup() {
        setupCount += 1;
        return () => h('div', { class: 'l' });
      },
    });
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 0, right: 0, minLeft: 0, minRight: 0 },
      slots: {
        left: leftSlot,
        center: '<div class="c">C</div>',
        right: '<div class="r">R</div>',
      },
    });

    expect(wrapper.find('.m-editor-layout-left').exists()).toBe(true);
    // 收起列不用 display:none，否则停靠其中的 fixed 浮窗会被一并隐藏
    expect(wrapper.find('.m-editor-layout-left').classes()).toContain('m-editor-layout-column-hidden');
    expect(wrapper.find('.m-editor-layout-right').classes()).toContain('m-editor-layout-column-hidden');
    const resizers = wrapper.findAll('.m-editor-resizer');
    expect(resizers.length).toBe(2);
    expect(resizers.every((resizer) => resizer.attributes('style')?.includes('display: none'))).toBe(true);
    expect(wrapper.find('.l').exists()).toBe(true);
    expect(wrapper.find('.r').exists()).toBe(true);
    expect((wrapper.emitted('change') as any[])[0][0]).toEqual({ left: 0, center: 1000, right: 0 });

    await wrapper.setProps({ left: 200, minLeft: 100 });
    await nextTick();
    expect(wrapper.find('.m-editor-layout-left').classes()).not.toContain('m-editor-layout-column-hidden');
    expect(setupCount).toBe(1);
  });

  test('updateWidth 暴露方法可重新计算', async () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    const before = (wrapper.emitted('change') as any[]).length;
    (wrapper.vm as any).updateWidth();
    const after = (wrapper.emitted('change') as any[]).length;
    expect(after).toBeGreaterThan(before);
  });

  test('left 超过容器宽度时回退到 1/3', () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 600, left: 800, right: 100 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    const events = wrapper.emitted('change') as any[];
    expect(events[0][0].left).toBeLessThan(800);
  });

  test('center 小于最小值时调整 right', () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 100, left: 50, right: 50, minCenter: 50 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    const events = wrapper.emitted('change') as any[];
    expect(events[0][0].center).toBeGreaterThanOrEqual(50);
  });

  test('画布不足时先向右栏再向左栏借宽度，且都不低于最小宽度', () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 1080,
        left: 345,
        right: 480,
        minLeft: 345,
        minRight: 300,
        minCenter: 400,
        splits: [{ key: 'code-block', width: 345 }],
        minSplit: 240,
      },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    // 借不到时保持最小宽度，总宽超出容器由根节点 min-width 兜底，不能算出负宽度
    expect((wrapper.emitted('change') as any[])[0][0]).toEqual({ left: 345, center: 400, right: 300 });
  });

  test('左栏还有余量时继续向左栏借宽度', () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 800, left: 500, right: 480, minLeft: 345, minRight: 300, minCenter: 400 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });

    expect((wrapper.emitted('change') as any[])[0][0]).toEqual({ left: 345, center: 400, right: 300 });
  });

  test('容器远小于各列最小宽度之和时不产生负宽度', () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 500,
        left: 345,
        right: 480,
        minLeft: 345,
        minRight: 300,
        minCenter: 400,
        splits: [{ key: 'code-block', width: 345 }],
        minSplit: 240,
      },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    expect((wrapper.emitted('change') as any[])[0][0]).toEqual({ left: 345, center: 400, right: 300 });
  });

  test('changeLeft 通过 Resizer change 触发', async () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    expect(resizers.length).toBeGreaterThan(0);
    await resizers[0].vm.$emit('change', { deltaX: 50 });
    expect(wrapper.emitted('update:left')).toBeTruthy();
    const updateLeft = wrapper.emitted('update:left') as any[];
    expect(updateLeft[0][0]).toBe(250);
  });

  test('changeRight 通过 Resizer change 触发', async () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    await resizers[1].vm.$emit('change', { deltaX: -30 });
    expect(wrapper.emitted('update:right')).toBeTruthy();
    expect((wrapper.emitted('update:right') as any[])[0][0]).toBe(230);
  });

  test('width 非正数、右栏超宽与无 width 时不崩溃', () => {
    const slots = { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' };

    const zeroWidth = mount(SplitView as any, {
      props: { width: 0, left: 100, right: 100 },
      slots,
    });
    expect(zeroWidth.emitted('change')).toBeUndefined();
    zeroWidth.unmount();

    const wideRight = mount(SplitView as any, {
      props: { width: 100, left: 10, right: 900, minRight: 1, minCenter: 50 },
      slots,
    });
    expect((wideRight.emitted('change') as any[])[0][0].right).toBeLessThan(900);
    wideRight.unmount();

    const autoWidth = mount(SplitView as any, { props: { left: 100, right: 100 }, slots });
    (autoWidth.vm as any).updateWidth();
    expect(() => autoWidth.unmount()).not.toThrow();
  });

  test('updateWidth 在 width 为 undefined 时使用 el.clientWidth', () => {
    const wrapper = mount(SplitView as any, {
      props: { left: 100, right: 100 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    const el = wrapper.find('.m-editor-layout').element as HTMLElement;
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: 600 });
    (wrapper.vm as any).updateWidth();
    const events = wrapper.emitted('change') as any[];
    expect(events[events.length - 1][0]).toBeDefined();
  });

  test('updateWidth 派发重算后的 center 而非旧值', async () => {
    const wrapper = mount(SplitView as any, {
      props: { left: 100, right: 100 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });
    const el = wrapper.find('.m-editor-layout').element as HTMLElement;
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: 600 });

    (wrapper.vm as any).updateWidth();
    await nextTick();

    // 旧实现直接派发 center.value（此处仍是初始 0），中间列渲染宽度与 columnWidth.center 都停在旧值
    const events = wrapper.emitted('change') as any[];
    expect(events[events.length - 1][0]).toEqual({ left: 100, center: 400, right: 100 });
    expect(wrapper.find('.m-editor-layout-center').attributes('style')).toContain('width: 400px');
  });

  test('拆分列渲染在左栏之后并从中间列扣除宽度', () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 1000,
        left: 200,
        right: 200,
        splits: [
          { key: 'layer', width: 100 },
          { key: 'code-block', width: 150 },
        ],
        minSplit: 80,
      },
      slots: {
        left: '<div class="l">L</div>',
        center: '<div class="c">C</div>',
        right: '<div class="r">R</div>',
        split: ({ columnKey }: any) => h('div', { class: `s-${columnKey}` }),
      },
    });

    const splits = wrapper.findAll('.m-editor-layout-split');
    expect(splits.length).toBe(2);
    expect(splits[0].attributes('style')).toContain('width: 100px');
    expect(splits[1].attributes('style')).toContain('width: 150px');
    expect(wrapper.find('.s-layer').exists()).toBe(true);
    expect(wrapper.find('.s-code-block').exists()).toBe(true);

    const layout = wrapper.find('.m-editor-layout');
    // min-width 按拆分列实际宽度之和兜底（100 + 150），否则总宽被低估，画布会被 flex 压到最小宽度以下
    expect(layout.attributes('style')).toContain('min-width: 257px');

    // change 载荷结构保持 {left, center, right}
    expect((wrapper.emitted('change') as any[])[0][0]).toEqual({ left: 200, center: 350, right: 200 });
  });

  test('拖拽拆分列 Resizer 触发 update:splits 且受最小宽度约束', async () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200, splits: [{ key: 'layer', width: 300 }], minSplit: 240 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    // left / split / right
    expect(resizers.length).toBe(3);

    await resizers[1].vm.$emit('change', { deltaX: 50 });
    expect((wrapper.emitted('update:splits') as any[])[0][0]).toEqual([{ key: 'layer', width: 350 }]);

    await resizers[1].vm.$emit('change', { deltaX: -500 });
    expect((wrapper.emitted('update:splits') as any[])[1][0]).toEqual([{ key: 'layer', width: 240 }]);
  });

  test('拆分列总宽受上限约束，其余列占用的宽度要扣掉', async () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 2000,
        left: 200,
        right: 200,
        minLeft: 200,
        minCenter: 400,
        minRight: 300,
        splits: [
          { key: 'layer', width: 300 },
          { key: 'code-block', width: 400 },
        ],
        minSplit: 240,
      },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    // 上限 = 2000 - 200 - 400 - 300 = 1100；另一列已占 400，本列最多 700，再宽就会把右栏挤出容器
    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    await resizers[1].vm.$emit('change', { deltaX: 900 });

    expect((wrapper.emitted('update:splits') as any[])[0][0]).toEqual([
      { key: 'layer', width: 700 },
      { key: 'code-block', width: 400 },
    ]);
  });

  test('拆分列总宽到上限时标记 is-at-limit', () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 2000,
        left: 200,
        right: 200,
        minLeft: 200,
        minCenter: 400,
        minRight: 300,
        splits: [{ key: 'layer', width: 1100 }],
        minSplit: 240,
      },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    expect(resizers[1].classes()).toContain('is-at-limit');
  });

  test('未传 width 时拆分列宽度变化触发重算', async () => {
    const wrapper = mount(SplitView as any, {
      props: { left: 100, right: 100, splits: [{ key: 'layer', width: 100 }] },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    const el = wrapper.find('.m-editor-layout').element as HTMLElement;
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: 800 });
    (wrapper.vm as any).updateWidth();

    const before = (wrapper.emitted('change') as any[]).length;
    await wrapper.setProps({ splits: [{ key: 'layer', width: 300 }] });
    expect((wrapper.emitted('change') as any[]).length).toBeGreaterThan(before);
  });

  test('changeSplit 找不到 key 时不派发', async () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200, splits: [{ key: 'layer', width: 300 }] },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    await wrapper.setProps({ splits: [] });
    expect(wrapper.emitted('update:splits')).toBeUndefined();
  });

  test('双击分隔条派发 reset 目标', async () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200, splits: [{ key: 'layer', width: 300 }] },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    // DOM 顺序：左栏 / 拆分列 / 右栏
    await resizers[0].vm.$emit('reset');
    await resizers[1].vm.$emit('reset');
    await resizers[2].vm.$emit('reset');

    const events = wrapper.emitted('reset') as any[];
    expect(events.map(([target]) => target)).toEqual(['left', { splitKey: 'layer' }, 'right']);
  });

  test('列到最小宽度时标记 is-at-limit', () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 1000,
        left: 100,
        right: 200,
        minLeft: 100,
        minRight: 100,
        minCenter: 400,
        splits: [{ key: 'layer', width: 240 }],
        minSplit: 240,
      },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    expect(resizers[0].classes()).toContain('is-at-limit');
    expect(resizers[1].classes()).toContain('is-at-limit');
    expect(resizers[2].classes()).not.toContain('is-at-limit');
  });

  test('画布被压到最小宽度时两侧分隔条都标记 is-at-limit', () => {
    const wrapper = mount(SplitView as any, {
      props: { width: 1000, left: 200, right: 200, minLeft: 100, minRight: 100, minCenter: 600 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });

    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    expect(resizers[0].classes()).toContain('is-at-limit');
    expect(resizers[1].classes()).toContain('is-at-limit');
  });

  test('拆分列实际宽度大于最小宽度时 min-width 按实际宽度兜底', () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 1600,
        left: 345,
        right: 300,
        minLeft: 345,
        minRight: 300,
        minCenter: 400,
        splits: [
          { key: 'layer', width: 345 },
          { key: 'data-source', width: 345 },
        ],
        minSplit: 240,
      },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    // 按 minSplit 算会低估成 1525px，容器 1600px 不出滚动条，画布被 flex 压到最小宽度以下
    expect(wrapper.find('.m-editor-layout').attributes('style')).toContain('min-width: 1735px');
  });

  test('未传 width 时外部改列宽触发重算', async () => {
    const wrapper = mount(SplitView as any, {
      props: { left: 100, right: 100 },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>' },
    });

    const el = wrapper.find('.m-editor-layout').element as HTMLElement;
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: 800 });
    (wrapper.vm as any).updateWidth();

    const before = (wrapper.emitted('change') as any[]).length;
    await wrapper.setProps({ left: 300 });
    expect((wrapper.emitted('change') as any[]).length).toBeGreaterThan(before);
  });

  test('容器过窄已有拆分列超上限时，拖拽不会直接跳到 minSplit', async () => {
    const wrapper = mount(SplitView as any, {
      props: {
        width: 800,
        left: 345,
        right: 300,
        minLeft: 345,
        minCenter: 400,
        minRight: 300,
        splits: [{ key: 'layer', width: 345 }],
        minSplit: 240,
      },
      slots: { left: '<div>L</div>', right: '<div>R</div>', center: '<div>C</div>', split: '<div>S</div>' },
    });

    const resizers = wrapper.findAllComponents({ name: 'MEditorResizer' });
    // 上限 = max(800 - 345 - 400 - 300, 0) = 0，当前列已超上限
    await resizers[1].vm.$emit('change', { deltaX: 100 });
    expect((wrapper.emitted('update:splits') as any[])[0][0]).toEqual([{ key: 'layer', width: 345 }]);

    // 允许继续缩小，但不能一步跳到 minSplit
    await resizers[1].vm.$emit('change', { deltaX: -55 });
    expect((wrapper.emitted('update:splits') as any[])[1][0]).toEqual([{ key: 'layer', width: 290 }]);

    await resizers[1].vm.$emit('change', { deltaX: -200 });
    expect((wrapper.emitted('update:splits') as any[])[2][0]).toEqual([{ key: 'layer', width: 240 }]);
  });
});
