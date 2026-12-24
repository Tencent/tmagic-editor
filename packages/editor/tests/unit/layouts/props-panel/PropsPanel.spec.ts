/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';

import { ENABLE_PROPS_FORM_VALIDATE } from '@editor/editorProps';
import PropsPanel from '@editor/layouts/props-panel/PropsPanel.vue';
import { PROPS_PANEL_FLOAT_BOX_STORAGE_KEY, PROPS_PANEL_FLOAT_STORAGE_KEY } from '@editor/utils/const';

const editorService = {
  get: vi.fn(),
  update: vi.fn(),
};
const uiService = { get: vi.fn(), set: vi.fn() };
const propsService = {
  on: vi.fn(),
  off: vi.fn(),
  getPropsConfig: vi.fn(async () => [{ name: 'x' }]),
};
const storageService = {
  getItem: vi.fn(),
  setItem: vi.fn(),
};

vi.mock('@editor/hooks/use-services', () => ({
  useServices: () => ({ editorService, uiService, propsService, storageService }),
}));

const showStylePanel = ref(false);
const showStylePanelToggleButton = ref(true);
const toggleStylePanel = vi.fn((v: boolean) => {
  showStylePanel.value = v;
});
vi.mock('@editor/layouts/props-panel/use-style-panel', () => ({
  useStylePanel: () => ({ showStylePanel, showStylePanelToggleButton, toggleStylePanel }),
}));

vi.mock('@editor/utils', async () => {
  const actual = await vi.importActual<any>('@editor/utils');
  return { ...actual, styleTabConfig: { items: [] } };
});

vi.mock('@editor/components/Icon.vue', () => ({
  default: defineComponent({
    name: 'IconStub',
    props: ['icon'],
    setup() {
      return () => h('i', { class: 'fake-icon' });
    },
  }),
}));

vi.mock('@editor/components/Resizer.vue', () => ({
  default: defineComponent({
    name: 'FakeResizer',
    emits: ['change'],
    setup(_p, { emit }) {
      return () =>
        h('div', {
          class: 'fake-resizer',
          onClick: () => emit('change', { deltaX: 50 }),
        });
    },
  }),
}));

vi.mock('@editor/components/FloatingBox.vue', () => ({
  default: defineComponent({
    name: 'FloatingBox',
    props: ['visible', 'width', 'height', 'title', 'position', 'frameworkWidth'],
    emits: ['update:visible', 'update:width', 'update:height', 'update:position', 'moveStart', 'moveEnd'],
    setup(p, { slots, emit }) {
      return () =>
        h(
          'div',
          {
            class: 'floating-box',
            'data-width': String(p.width),
            'data-height': String(p.height),
            'data-left': String(p.position?.left),
            'data-top': String(p.position?.top),
          },
          [
            h('button', {
              class: 'float-close-btn',
              onClick: () => emit('update:visible', false),
            }),
            h('button', {
              class: 'float-resize-btn',
              onClick: () => {
                emit('update:width', 520);
                emit('update:height', 640);
                emit('update:position', { left: 123, top: 88 });
              },
            }),
            h('button', {
              class: 'float-move-start-btn',
              onClick: () => emit('moveStart'),
            }),
            h('button', {
              class: 'float-move-end-btn',
              onClick: () => emit('moveEnd'),
            }),
            slots.body?.(),
          ],
        );
    },
  }),
}));

const mountedHandlers: any[] = [];
let formPanelSetupCount = 0;
vi.mock('@editor/layouts/props-panel/FormPanel.vue', () => ({
  default: defineComponent({
    name: 'FormPanel',
    props: ['config', 'values', 'formKey', 'disabledShowSrc'],
    emits: ['submit', 'submit-error', 'form-error', 'mounted', 'unmounted'],
    setup(_p, { emit, expose }) {
      formPanelSetupCount += 1;
      mountedHandlers.push(emit);
      expose({ configForm: { formState: { foo: 'bar' } } });
      return () =>
        h('div', { class: 'fake-form-panel' }, [
          h('button', {
            class: 'submit-btn',
            onClick: () =>
              emit(
                'submit',
                { id: 'n1', style: { color: 'red', empty: '' } },
                { changeRecords: [{ propPath: 'style.bg', value: '' }] },
              ),
          }),
          h('button', {
            class: 'submit-with-err-btn',
            onClick: () =>
              emit('submit', { id: 'n1', style: { color: 'red' } }, { changeRecords: [] }, new Error('校验失败详情')),
          }),
          // 模拟属性面板 CodeEditor 源码保存：完整节点，无 eventData（对应 saveCode 路径）
          h('button', {
            class: 'code-save-btn',
            onClick: () => emit('submit', { id: 'n1', type: 'text', style: { color: 'red', width: '' } }),
          }),
          // 模拟样式面板 CodeEditor 源码保存：仅 { style }（FormPanel codeValueKey=style）
          h('button', {
            class: 'style-code-save-btn',
            onClick: () => emit('submit', { style: { color: 'blue', width: '' } }),
          }),
          h('button', {
            class: 'submit-err-btn',
            onClick: () => emit('submit-error', new Error('e')),
          }),
          h('button', { class: 'form-err-btn', onClick: () => emit('form-error', new Error('e')) }),
          h('button', { class: 'mounted-btn', onClick: () => emit('mounted', { proxy: true }) }),
          h('button', { class: 'unmounted-btn', onClick: () => emit('unmounted') }),
        ]);
    },
  }),
}));

vi.mock('@tmagic/design', () => ({
  TMagicButton: defineComponent({
    name: 'TMagicButton',
    inheritAttrs: false,
    setup(_p, { slots, attrs }) {
      return () =>
        h(
          'button',
          {
            ...attrs,
            class: ['fake-btn', (attrs as any).class].filter(Boolean).join(' '),
          },
          slots.default?.(),
        );
    },
  }),
}));

vi.mock('@tmagic/utils', async () => {
  const actual = await vi.importActual<any>('@tmagic/utils');
  return { ...actual, setValueByKeyPath: vi.fn() };
});

beforeEach(() => {
  vi.clearAllMocks();
  mountedHandlers.length = 0;
  formPanelSetupCount = 0;
  showStylePanel.value = false;
  showStylePanelToggleButton.value = true;
  storageService.getItem.mockImplementation((key: string) => {
    if (key === PROPS_PANEL_FLOAT_STORAGE_KEY || key === PROPS_PANEL_FLOAT_BOX_STORAGE_KEY) return null;
    return 300;
  });
  uiService.get.mockImplementation((k: string) => {
    if (k === 'columnWidth') return { right: 400 };
    if (k === 'frameworkRect') return { width: 1200, height: 800 };
    if (k === 'navMenuRect') return { top: 0, height: 40 };
    return null;
  });
  editorService.get.mockImplementation((k: string) => {
    if (k === 'node') return { id: 'n1', type: 'text', text: 'hello', style: { width: 100, color: 'old' } };
    if (k === 'nodes') return [{ id: 'n1' }];
    return null;
  });
});

describe('PropsPanel', () => {
  test('渲染 FormPanel', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    expect(wrapper.find('.fake-form-panel').exists()).toBe(true);
  });

  test('init 调用 getPropsConfig', async () => {
    mount(PropsPanel, { props: {} as any });
    await new Promise((r) => setTimeout(r, 0));
    expect(propsService.getPropsConfig).toHaveBeenCalled();
  });

  test('把当前节点 id 作为 formKey 传给两个 FormPanel', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await wrapper.vm.$nextTick();
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.vm.$nextTick();

    const panels = wrapper.findAllComponents({ name: 'FormPanel' });
    expect(panels.length).toBeGreaterThan(0);
    panels.forEach((panel) => expect(panel.props('formKey')).toBe('n1'));
  });

  test('formKey 与 values 同步更新，不早于异步返回的新节点值', async () => {
    const node = ref<any>({ id: 'n1', type: 'text' });
    editorService.get.mockImplementation((k: string) => (k === 'node' ? node.value : [node.value]));
    let release!: () => void;
    const wrapper = mount(PropsPanel, { props: {} as any });
    await new Promise((r) => setTimeout(r, 0));
    const panel = () => wrapper.findComponent({ name: 'FormPanel' });
    expect(panel().props('formKey')).toBe('n1');

    propsService.getPropsConfig.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve([{ name: 'y' }]))),
    );
    node.value = { id: 'n2', type: 'text' };
    await nextTick();

    expect(panel().props('formKey')).toBe('n1');
    expect(panel().props('values').id).toBe('n1');

    release();
    await new Promise((r) => setTimeout(r, 0));

    expect(panel().props('formKey')).toBe('n2');
    expect(panel().props('values').id).toBe('n2');
  });

  test('node 为空时清空 config', async () => {
    editorService.get.mockImplementation((k: string) => (k === 'nodes' ? [] : null));
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    void wrapper;
    expect(propsService.getPropsConfig).not.toHaveBeenCalled();
  });

  test('submit 触发 editorService.update', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.find('.submit-btn').trigger('click');
    expect(editorService.update).toHaveBeenCalled();
    const calledNode = (editorService.update.mock.calls[0] as any)[0];
    expect(calledNode.style.color).toBe('red');
    expect(calledNode.style.empty).toBeUndefined();
  });

  test('未启用 enablePropsFormValidate 时 update 不携带 invalidInfo', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.find('.submit-with-err-btn').trigger('click');
    const options = (editorService.update.mock.calls[0] as any)[1];
    expect(options.invalidInfo).toBeUndefined();
  });

  test('启用 enablePropsFormValidate 时属性表单校验失败携带 invalidInfo(source=props)', async () => {
    const wrapper = mount(PropsPanel, {
      props: {} as any,
      global: { provide: { [ENABLE_PROPS_FORM_VALIDATE]: computed(() => true) } },
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.find('.submit-with-err-btn').trigger('click');

    const options = (editorService.update.mock.calls[0] as any)[1];
    expect(options.invalidInfo).toEqual({ id: 'n1', source: 'props', error: '校验失败详情' });
  });

  test('启用 enablePropsFormValidate 且校验成功时不携带 invalidInfo（保持错误状态不变）', async () => {
    const wrapper = mount(PropsPanel, {
      props: {} as any,
      global: { provide: { [ENABLE_PROPS_FORM_VALIDATE]: computed(() => true) } },
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.find('.submit-btn').trigger('click');

    const options = (editorService.update.mock.calls[0] as any)[1];
    expect(options.invalidInfo).toBeUndefined();
  });

  test('启用 enablePropsFormValidate 时样式表单提交携带 invalidInfo(source=style)', async () => {
    showStylePanel.value = true;
    const wrapper = mount(PropsPanel, {
      props: {} as any,
      global: { provide: { [ENABLE_PROPS_FORM_VALIDATE]: computed(() => true) } },
    });
    await new Promise((r) => setTimeout(r, 0));
    // 第二个 FormPanel 为样式面板
    const styleSubmitBtns = wrapper.findAll('.submit-with-err-btn');
    expect(styleSubmitBtns.length).toBe(2);
    await styleSubmitBtns[1].trigger('click');

    const options = (editorService.update.mock.calls[0] as any)[1];
    expect(options.invalidInfo.source).toBe('style');
  });

  test('CodeEditor 源码保存不携带 invalidInfo（未经表单校验，不应改动错误状态）', async () => {
    const wrapper = mount(PropsPanel, {
      props: {} as any,
      global: { provide: { [ENABLE_PROPS_FORM_VALIDATE]: computed(() => true) } },
    });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.find('.code-save-btn').trigger('click');

    const options = (editorService.update.mock.calls[0] as any)[1];
    expect(options.invalidInfo).toBeUndefined();
    // historySource 应为 code
    expect(options.historySource).toBe('code');
    // 属性面板源码保存应整节点替换，避免 merge 保留已删除字段
    expect(options.replace).toBe(true);
  });

  test('CodeEditor 源码保存时 style 中的空字符串值被保留（表示清除该样式）', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.find('.code-save-btn').trigger('click');

    const calledNode = (editorService.update.mock.calls[0] as any)[0];
    expect(calledNode.style.color).toBe('red');
    expect(calledNode.style.width).toBe('');
  });

  test('样式面板源码保存：将新 style 替换到原节点后整节点 replace', async () => {
    showStylePanel.value = true;
    const wrapper = mount(PropsPanel, { props: {} as any });
    await new Promise((r) => setTimeout(r, 0));

    // 第二个 FormPanel 为样式面板
    const styleCodeBtns = wrapper.findAll('.style-code-save-btn');
    expect(styleCodeBtns.length).toBe(2);
    await styleCodeBtns[1].trigger('click');

    const [calledNode, options] = editorService.update.mock.calls[0] as any;
    expect(options.replace).toBe(true);
    expect(options.historySource).toBe('code');
    // 原节点其它字段保留
    expect(calledNode.id).toBe('n1');
    expect(calledNode.type).toBe('text');
    expect(calledNode.text).toBe('hello');
    // style 被源码内容整段替换（旧 width:100 / color:old 不再 merge 保留）
    expect(calledNode.style).toEqual({ color: 'blue', width: '' });
  });

  test('表单字段编辑不使用 replace', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await new Promise((r) => setTimeout(r, 0));
    await wrapper.find('.submit-btn').trigger('click');

    const options = (editorService.update.mock.calls[0] as any)[1];
    expect(options.replace).toBe(false);
  });

  test('mounted 事件 emit', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await wrapper.find('.mounted-btn').trigger('click');
    expect(wrapper.emitted('mounted')).toBeTruthy();
  });

  test('unmounted 事件 emit', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await wrapper.find('.unmounted-btn').trigger('click');
    expect(wrapper.emitted('unmounted')).toBeTruthy();
  });

  test('form-error 事件转发', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await wrapper.find('.form-err-btn').trigger('click');
    expect(wrapper.emitted('form-error')).toBeTruthy();
  });

  test('Resizer change 限制宽度', async () => {
    showStylePanel.value = true;
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    await wrapper.find('.fake-resizer').trigger('click');
    expect(storageService.setItem).toHaveBeenCalled();
  });

  test('点击 toggle 按钮 toggleStylePanel(true)', async () => {
    showStylePanelToggleButton.value = true;
    showStylePanel.value = false;
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    // 直接调用 toggleStylePanel 验证逻辑
    const buttons = wrapper.findAll('.fake-btn');
    expect(buttons.length).toBeGreaterThan(0);
    await buttons[buttons.length - 1].trigger('click');
    expect(toggleStylePanel).toHaveBeenCalledWith(true);
  });

  test('expose getFormState 返回 formState', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    expect((wrapper.vm as any).getFormState()).toEqual({ foo: 'bar' });
  });

  test('off propsService 监听 on unmount', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    wrapper.unmount();
    expect(propsService.off).toHaveBeenCalledWith('props-configs-change', expect.any(Function));
  });

  test('右上角浮动按钮点击后隐藏右栏并把面板移入浮动面板，不重建组件', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    expect(formPanelSetupCount).toBe(1);

    const floatBtn = wrapper.find('.m-editor-props-panel-float-icon');
    expect(floatBtn.exists()).toBe(true);
    expect(floatBtn.findComponent({ name: 'IconStub' }).props('icon').name).toBe('TopRight');
    expect(floatBtn.attributes('link')).toBeDefined();
    expect(floatBtn.attributes('size')).toBe('small');
    expect(floatBtn.attributes('circle')).toBeUndefined();

    await floatBtn.trigger('click');
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('hidePropsPanel', true);
    expect(storageService.setItem).toHaveBeenCalledWith(PROPS_PANEL_FLOAT_STORAGE_KEY, true, {
      protocol: 'boolean',
    });
    expect(storageService.setItem).toHaveBeenCalledWith(
      PROPS_PANEL_FLOAT_BOX_STORAGE_KEY,
      { left: 624, top: 8, width: 400, height: 760 },
      { protocol: 'json' },
    );
    const floatingBox = wrapper.find('.floating-box').element as HTMLElement;
    expect(wrapper.find('.floating-box').exists()).toBe(true);
    expect(floatingBox!.querySelector('.m-editor-props-panel')).not.toBeNull();
    // Teleport 只移动 DOM，不重建组件实例
    expect(formPanelSetupCount).toBe(1);
    // 浮动后按钮隐藏
    expect(floatingBox!.querySelector('.m-editor-props-panel-float-icon')).toBeNull();

    wrapper.unmount();
  });

  test('刷新后从缓存恢复浮动窗口的位置与大小，并在拖拽缩放后更新缓存', async () => {
    const cachedBox = { left: 100, top: 80, width: 500, height: 600 };
    storageService.getItem.mockImplementation((key: string) => {
      if (key === PROPS_PANEL_FLOAT_STORAGE_KEY) return true;
      if (key === PROPS_PANEL_FLOAT_BOX_STORAGE_KEY) return cachedBox;
      return 300;
    });
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('hidePropsPanel', true);
    expect(wrapper.find('.m-editor-props-panel-float-icon').exists()).toBe(false);
    const floatingBox = wrapper.find('.floating-box').element as HTMLElement;
    expect(wrapper.find('.floating-box').exists()).toBe(true);
    expect(floatingBox!.querySelector('.m-editor-props-panel')).not.toBeNull();
    expect(floatingBox!.getAttribute('data-left')).toBe('100');
    expect(floatingBox!.getAttribute('data-top')).toBe('80');
    expect(floatingBox!.getAttribute('data-width')).toBe('500');
    expect(floatingBox!.getAttribute('data-height')).toBe('600');

    (wrapper.find('.float-resize-btn').element as HTMLButtonElement).click();
    await nextTick();
    expect(storageService.setItem).toHaveBeenCalledWith(
      PROPS_PANEL_FLOAT_BOX_STORAGE_KEY,
      { left: 123, top: 88, width: 520, height: 640 },
      { protocol: 'json' },
    );

    wrapper.unmount();
  });

  test('拖拽缩放期间不写缓存，结束后统一落盘一次', async () => {
    storageService.getItem.mockImplementation((key: string) => {
      if (key === PROPS_PANEL_FLOAT_STORAGE_KEY) return true;
      if (key === PROPS_PANEL_FLOAT_BOX_STORAGE_KEY) return { left: 100, top: 80, width: 500, height: 600 };
      return 300;
    });
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    await nextTick();

    (wrapper.find('.float-move-start-btn').element as HTMLButtonElement).click();
    storageService.setItem.mockClear();

    // 交互期间几何每帧都在变，不应逐帧写缓存
    (wrapper.find('.float-resize-btn').element as HTMLButtonElement).click();
    await nextTick();
    expect(storageService.setItem).not.toHaveBeenCalledWith(
      PROPS_PANEL_FLOAT_BOX_STORAGE_KEY,
      expect.anything(),
      expect.anything(),
    );

    (wrapper.find('.float-move-end-btn').element as HTMLButtonElement).click();
    await nextTick();
    expect(storageService.setItem).toHaveBeenCalledWith(
      PROPS_PANEL_FLOAT_BOX_STORAGE_KEY,
      { left: 123, top: 88, width: 520, height: 640 },
      { protocol: 'json' },
    );

    wrapper.unmount();
  });

  test('浏览器变小时浮窗左上角回到可视区域，尺寸不变', async () => {
    storageService.getItem.mockImplementation((key: string) => {
      if (key === PROPS_PANEL_FLOAT_STORAGE_KEY) return true;
      if (key === PROPS_PANEL_FLOAT_BOX_STORAGE_KEY) return { left: 800, top: 500, width: 600, height: 700 };
      return 300;
    });

    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();

    Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: 500 });
    Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: 400 });
    globalThis.dispatchEvent(new Event('resize'));
    await nextTick();

    const floatingBox = wrapper.find('.floating-box').element as HTMLElement;
    expect(wrapper.find('.floating-box').exists()).toBe(true);
    expect(floatingBox!.getAttribute('data-left')).toBe('0');
    expect(floatingBox!.getAttribute('data-top')).toBe('0');
    expect(floatingBox!.getAttribute('data-width')).toBe('600');
    expect(floatingBox!.getAttribute('data-height')).toBe('700');

    wrapper.unmount();
    Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: 768 });
  });

  test('关闭浮动面板后恢复右栏，面板回到原位', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();

    await wrapper.find('.m-editor-props-panel-float-icon').trigger('click');
    await nextTick();
    await nextTick();

    const closeBtn = wrapper.find('.float-close-btn').element as HTMLButtonElement;
    closeBtn.click();
    await nextTick();
    await nextTick();

    expect(uiService.set).toHaveBeenCalledWith('hidePropsPanel', false);
    expect(storageService.setItem).toHaveBeenCalledWith(PROPS_PANEL_FLOAT_STORAGE_KEY, false, {
      protocol: 'boolean',
    });
    // 停靠模式下外壳常驻，只从浮动态切回内联态
    expect(wrapper.findComponent({ name: 'FloatingBox' }).props('visible')).toBe(false);
    expect(formPanelSetupCount).toBe(1);
    expect(wrapper.find('.m-editor-props-panel-float-icon').exists()).toBe(true);

    wrapper.unmount();
  });

  test('展示样式面板时浮动按钮避开样式面板', async () => {
    showStylePanel.value = true;
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    expect(wrapper.find('.m-editor-props-panel-float-icon.with-style-panel').exists()).toBe(true);
    wrapper.unmount();
  });

  test('浮动状态下卸载组件会恢复右栏', async () => {
    const wrapper = mount(PropsPanel, { props: {} as any });
    await nextTick();
    await wrapper.find('.m-editor-props-panel-float-icon').trigger('click');
    await nextTick();
    await nextTick();

    wrapper.unmount();
    expect(uiService.set).toHaveBeenCalledWith('hidePropsPanel', false);
  });
});
