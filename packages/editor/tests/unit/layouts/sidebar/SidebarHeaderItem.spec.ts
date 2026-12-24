/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import { mount } from '@vue/test-utils';

import SidebarHeaderItem from '@editor/layouts/sidebar/SidebarHeaderItem.vue';

const contentMenuShow = vi.fn();
vi.mock('@editor/components/ContentMenu.vue', () => ({
  default: defineComponent({
    name: 'ContentMenu',
    props: ['menuData'],
    emits: ['hide'],
    setup(p, { expose }) {
      expose({ show: contentMenuShow });
      return () =>
        h(
          'div',
          { class: 'content-menu' },
          (p.menuData || []).map((item: any, index: number) =>
            h(
              'button',
              {
                class: `menu-item-${index}`,
                key: index,
                'data-disabled': String(!!item.disabled),
                onClick: () => {
                  if (!item.disabled) item.handler?.();
                },
              },
              item.text,
            ),
          ),
        );
    },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

const globalStubs = {
  MIcon: defineComponent({
    name: 'MIcon',
    props: ['icon'],
    setup: () => () => h('i', { class: 'fake-icon' }),
  }),
};

describe('SidebarHeaderItem', () => {
  test('渲染图标与标题，并应用 tabStyle 与激活态', () => {
    const icon = defineComponent({ render: () => null });
    const wrapper = mount(SidebarHeaderItem, {
      props: {
        config: { $key: 'layer', text: '已选组件', icon, tabStyle: { color: 'red' } },
        index: 1,
        active: true,
        splitDisabled: false,
      },
      global: { stubs: globalStubs },
    });

    expect(wrapper.classes()).toContain('m-editor-sidebar-header-item');
    expect(wrapper.classes()).toContain('is-active');
    expect(wrapper.attributes('draggable')).toBe('true');
    expect(wrapper.attributes('style')).toContain('color: red');
    expect(wrapper.find('.fake-icon').exists()).toBe(true);
    expect(wrapper.find('.magic-editor-tab-panel-title').text()).toBe('已选组件');
    wrapper.unmount();
  });

  test('无图标与标题时不渲染，draggable 可关闭', () => {
    const wrapper = mount(SidebarHeaderItem, {
      props: {
        config: { $key: 'empty', draggable: false },
        index: 0,
        active: false,
        splitDisabled: false,
      },
      global: { stubs: globalStubs },
    });

    expect(wrapper.classes()).not.toContain('is-active');
    expect(wrapper.attributes('draggable')).toBe('false');
    expect(wrapper.find('.fake-icon').exists()).toBe(false);
    expect(wrapper.find('.magic-editor-tab-panel-title').exists()).toBe(false);
    wrapper.unmount();
  });

  test('触发 click、contextmenu、dragstart、dragend 事件', async () => {
    const config = { $key: 'layer', text: '已选组件' };
    const wrapper = mount(SidebarHeaderItem, {
      props: { config, index: 2, active: false, splitDisabled: false },
      global: { stubs: globalStubs },
    });

    await wrapper.trigger('click');
    expect(wrapper.emitted('click')?.[0]).toEqual([config, 2]);

    await wrapper.trigger('dragstart');
    expect(wrapper.emitted('dragstart')).toHaveLength(1);
    expect(wrapper.emitted('dragstart')?.[0]?.[0]).toBeInstanceOf(Event);

    await wrapper.trigger('dragend');
    expect(wrapper.emitted('dragend')?.[0]?.[0]).toBe('layer');
    expect(wrapper.emitted('dragend')?.[0]?.[1]).toBeInstanceOf(Event);

    wrapper.unmount();
  });

  test('右键菜单展示并派发浮动弹窗与向右拆分', async () => {
    const wrapper = mount(SidebarHeaderItem, {
      props: {
        config: { $key: 'layer', text: '已选组件' },
        index: 1,
        active: false,
        splitDisabled: true,
      },
      attachTo: document.body,
    });

    await wrapper.trigger('contextmenu', { clientX: 120 });
    await nextTick();
    expect(contentMenuShow).toHaveBeenCalled();

    const items = document.querySelectorAll('.content-menu .menu-item-0, .content-menu .menu-item-1');
    expect(Array.from(items).map((item) => item.textContent)).toEqual(['浮动弹窗', '向右拆分']);
    expect(items[1].getAttribute('data-disabled')).toBe('true');

    (items[0] as HTMLButtonElement).click();
    expect(wrapper.emitted('float-box')?.[0]).toEqual(['layer', 120]);

    await wrapper.setProps({ splitDisabled: false });
    (document.querySelector('.content-menu .menu-item-1') as HTMLButtonElement).click();
    expect(wrapper.emitted('split')?.[0]).toEqual(['layer']);

    wrapper.unmount();
  });

  test('draggable=false 时右键菜单禁用浮动与拆分', async () => {
    const wrapper = mount(SidebarHeaderItem, {
      props: {
        config: { $key: 'layer', text: '已选组件', draggable: false },
        index: 1,
        active: false,
        splitDisabled: false,
      },
      attachTo: document.body,
    });

    await wrapper.trigger('contextmenu', { clientX: 120 });
    await nextTick();

    const items = document.querySelectorAll('.content-menu .menu-item-0, .content-menu .menu-item-1');
    expect(items[0].getAttribute('data-disabled')).toBe('true');
    expect(items[1].getAttribute('data-disabled')).toBe('true');

    (items[0] as HTMLButtonElement).click();
    (items[1] as HTMLButtonElement).click();
    expect(wrapper.emitted('float-box')).toBeUndefined();
    expect(wrapper.emitted('split')).toBeUndefined();

    wrapper.unmount();
  });
});
