/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { describe, expect, test, vi } from 'vitest';
import { defineComponent, nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import ElementPlus from 'element-plus';

import Table from '@form/containers/table/Table.vue';
import MagicForm from '@form/index';

// el-table 在 happy-dom 下的 MutationObserver 会报错，这里直接 stub 掉表格本体；
// 导入 / 清空 / 新增按钮的显隐只取决于 importable & isCompare，与表格渲染无关。
const createSortable = vi.hoisted(() =>
  vi.fn((_element: HTMLElement, _options: { onEnd: (event: { oldIndex: number; newIndex: number }) => void }) => ({
    destroy: vi.fn(),
  })),
);
vi.mock('sortablejs', () => ({ default: { create: createSortable } }));

const mountTable = (props: any, stubs = {}) =>
  mount(Table as any, {
    global: {
      plugins: [ElementPlus as any, MagicForm as any],
      // 设计层 TMagicTable 组件名为 TMTable，底层渲染 el-table，故按真实名 stub
      stubs: { TMTable: true, TMagicTable: true, ElTable: true, ...stubs },
    },
    props: {
      name: 'list',
      prop: 'list',
      config: {
        type: 'table',
        name: 'list',
        importable: true,
        items: [{ name: 'text', type: 'text' }],
      },
      model: { list: [{ text: 'a' }] },
      ...props,
    },
  });

describe('Table container —— 对比模式', () => {
  test('非对比模式展示「清空」等导入相关按钮', async () => {
    const wrapper = mountTable({ isCompare: false });
    await nextTick();
    expect(wrapper.text()).toContain('清空');
  });

  test('对比模式隐藏「清空」等导入相关按钮', async () => {
    const wrapper = mountTable({ isCompare: true, lastValues: { list: [{ text: 'a' }] } });
    await nextTick();
    expect(wrapper.text()).not.toContain('清空');
  });

  test.each([undefined, null])('waits for rows before rendering pagination (%s)', async (list) => {
    const wrapper = mountTable({
      config: { type: 'table', name: 'list', items: [], pagination: true },
      model: { list },
    });
    expect(wrapper.findComponent({ name: 'TMPagination' }).exists()).toBe(false);

    await wrapper.setProps({ model: { list: [{ id: 1 }] } });
    expect(wrapper.getComponent({ name: 'TMPagination' }).props('total')).toBe(1);
    wrapper.unmount();
  });

  test('model 为空时不渲染表格，且不触发 ElOnlyChild 警告', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mountTable({ model: { list: undefined } });
    await nextTick();
    expect(
      warn.mock.calls.some((args) => args.some((arg) => String(arg?.message ?? arg).includes('ElOnlyChild'))),
    ).toBe(false);
    warn.mockRestore();
  });
});

test('dragging on the second page reorders the visible rows', async () => {
  const list = Array.from({ length: 13 }, (_, id) => ({ id }));
  const table = defineComponent({
    name: 'TMTable',
    template: '<table><tbody class="t-table__body"></tbody></table>',
    methods: {
      getEl() {
        return this.$el;
      },
    },
  });
  const wrapper = mountTable(
    {
      model: { list },
      config: { type: 'table', name: 'list', items: [], pagination: true, dropSort: true },
    },
    { TMTable: table, TMagicTable: table, TMPagination: true },
  );
  await vi.waitFor(() => expect(createSortable).toHaveBeenCalled());
  wrapper.getComponent({ name: 'TMPagination' }).vm.$emit('current-change', 2);
  await nextTick();
  const [, options] = createSortable.mock.lastCall!;
  options.onEnd({ oldIndex: 0, newIndex: 2 });
  expect(wrapper.emitted('change')?.[0][0]).toEqual([...list.slice(0, 10), list[11], list[12], list[10]]);
  wrapper.unmount();
});
