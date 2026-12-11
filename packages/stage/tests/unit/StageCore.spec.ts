/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { MoveableOptions } from 'moveable';

import { setIdToEl } from '@tmagic/core';

import { RenderType, StageDragStatus } from '../../src/const';
import StageCore from '../../src/StageCore';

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
      getFrame: vi.fn(() => ({ get: vi.fn(() => 'transform(1)') })),
      getUpdatedElRect: vi.fn(() => ({ left: 0, top: 0, width: 100, height: 100 })),
    }),
  },
}));

vi.mock('moveable', () => ({
  default: class MockMoveable {
    on() {
      return this;
    }
    destroy() {}
    updateRect() {}
    updateTarget() {}
    dragStart() {}
  },
}));

vi.mock('@scena/guides', () => ({
  default: class MockGuides {
    on = vi.fn();
    off = vi.fn();
    destroy = vi.fn();
    resize = vi.fn();
    setState = vi.fn();
    scroll = vi.fn();
    scrollGuides = vi.fn();
  },
}));

vi.mock('@zumer/snapdom', () => ({
  snapdom: vi.fn(async () => ({
    toPng: vi.fn(async () => 'png-data'),
  })),
}));

afterEach(() => {
  globalThis.document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('StageCore', () => {
  const createStage = () => {
    const host = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(host);
    const page = globalThis.document.createElement('div');
    page.className = 'magic-ui-page';
    setIdToEl()(page, 'page_1');
    page.style.cssText = 'position:relative;width:375px;height:667px;';

    const stage = new StageCore({
      renderType: RenderType.NATIVE,
      disabledRule: true,
      render: async () => page,
    });
    return { host, page, stage };
  };

  const mountRuntime = (stage: StageCore) => {
    stage.renderer?.getMagicApi().onRuntimeReady({
      add: vi.fn(),
      remove: vi.fn(),
      update: vi.fn(),
      select: vi.fn(async () => undefined),
    } as any);
  };

  test('mount 挂载 renderer 与 mask 并派发 mounted', async () => {
    const { host, stage } = createStage();
    const fn = vi.fn();
    stage.on('mounted', fn);
    await stage.mount(host);
    expect(fn).toHaveBeenCalled();
    stage.destroy();
  });

  test('iframeSandbox 透传到 iframe 的 sandbox 属性', async () => {
    const host = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(host);
    const sandbox = 'allow-scripts allow-same-origin';
    const stage = new StageCore({
      renderType: RenderType.IFRAME,
      runtimeUrl: '',
      iframeSandbox: sandbox,
      disabledRule: true,
    });
    await stage.mount(host);
    expect(host.querySelector('iframe')!.getAttribute('sandbox')).toBe(sandbox);
    stage.destroy();
  });

  test('select 选中节点并触发 flash', async () => {
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const node = globalThis.document.createElement('div');
    setIdToEl()(node, 'btn_1');
    node.style.cssText = 'position:absolute;left:0;top:0;width:50px;height:30px;';
    page.appendChild(node);

    const selectFn = vi.fn();
    stage.on('select', selectFn);
    await stage.select('btn_1');
    expect(stage.actionManager?.getSelectedEl()).toBe(node);
    stage.destroy();
  });

  test('multiSelect / highlight / clearHighlight', async () => {
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const n1 = globalThis.document.createElement('div');
    setIdToEl()(n1, 'n1');
    n1.style.cssText = 'position:absolute;width:10px;height:10px;';
    const n2 = globalThis.document.createElement('div');
    setIdToEl()(n2, 'n2');
    n2.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.append(n1, n2);

    await stage.multiSelect(['n1', 'n2']);
    expect(stage.actionManager?.getSelectedElList()).toHaveLength(2);

    stage.highlight('n1');
    expect(stage.actionManager?.getHighlightEl()).toBe(n1);
    stage.clearHighlight();
    expect(stage.actionManager?.getHighlightEl()).toBeUndefined();
    stage.destroy();
  });

  test('clearGuides / setZoom / disableMultiSelect 代理到子模块', async () => {
    const { host, stage } = createStage();
    await stage.mount(host);
    stage.setZoom(1.2);
    stage.clearGuides();
    stage.disableMultiSelect();
    stage.enableMultiSelect();
    stage.setAlwaysMultiSelect(true);
    expect(stage.actionManager).toBeTruthy();
    stage.destroy();
  });

  test('destroy 清理所有子模块', async () => {
    const { host, stage } = createStage();
    await stage.mount(host);
    stage.destroy();
    expect(stage.renderer).toBeNull();
    expect(stage.mask).toBeNull();
    expect(stage.actionManager).toBeNull();
  });

  test('update / add / remove 代理 renderer', async () => {
    const { host, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const runtime = await stage.renderer!.getRuntime();
    await stage.add({ config: { id: 'a' } } as any);
    await stage.remove({ id: 'a' } as any);
    await stage.update({ config: { id: 'a' } } as any);
    expect(runtime.add).toHaveBeenCalled();
    expect(runtime.remove).toHaveBeenCalled();
    expect(runtime.update).toHaveBeenCalled();
    stage.destroy();
  });

  test('delayedMarkContainer 与 getMoveableOption 可调用', async () => {
    const { host, stage } = createStage();
    await stage.mount(host);
    expect(stage.delayedMarkContainer(mouseAtOrigin())).toBeUndefined();
    expect(stage.getMoveableOption('draggable' satisfies keyof MoveableOptions)).toBeUndefined();
    stage.destroy();
  });

  test('delayedMarkContainer 将新增标识透传给 actionManager', async () => {
    const { host, stage } = createStage();
    await stage.mount(host);
    const spy = vi.spyOn(stage.actionManager!, 'delayedMarkContainer');
    const event = mouseAtOrigin();
    stage.delayedMarkContainer(event, [], true);
    expect(spy).toHaveBeenCalledWith(event, [], true);
    stage.destroy();
  });

  test('autoScrollIntoView 选中时调用 mask.observerIntersection', async () => {
    const host = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(host);
    const page = globalThis.document.createElement('div');
    page.className = 'magic-ui-page';
    setIdToEl()(page, 'page_1');
    const node = globalThis.document.createElement('div');
    setIdToEl()(node, 'scroll-node');
    node.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.appendChild(node);

    const stage = new StageCore({
      renderType: RenderType.NATIVE,
      disabledRule: true,
      autoScrollIntoView: true,
      render: async () => page,
    });
    await stage.mount(host);
    mountRuntime(stage);
    const spy = vi.spyOn(stage.mask!, 'observerIntersection');
    await stage.select('scroll-node');
    expect(spy).toHaveBeenCalledWith(node);
    stage.destroy();
  });

  test('page-el-update 触发 mask.observe 与 runtime-ready 事件', async () => {
    const { host, stage } = createStage();
    const readyFn = vi.fn();
    const pageFn = vi.fn();
    stage.on('runtime-ready', readyFn);
    stage.on('page-el-update', pageFn);
    await stage.mount(host);
    mountRuntime(stage);
    const page = globalThis.document.createElement('div');
    stage.renderer!.getMagicApi().onPageElUpdate(page);
    expect(pageFn).toHaveBeenCalledWith(page);
    expect(stage.mask?.page).toBe(page);
    stage.destroy();
  });

  test('page-el-update 重置滚动后，对仍挂载的选中节点重新触发 scrollIntoView', async () => {
    const host = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(host);
    const page = globalThis.document.createElement('div');
    page.className = 'magic-ui-page';
    setIdToEl()(page, 'page_1');
    const node = globalThis.document.createElement('div');
    setIdToEl()(node, 'scroll-node');
    node.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.appendChild(node);

    const stage = new StageCore({
      renderType: RenderType.NATIVE,
      disabledRule: true,
      autoScrollIntoView: true,
      render: async () => page,
    });
    await stage.mount(host);
    mountRuntime(stage);
    await stage.select('scroll-node');

    const spy = vi.spyOn(stage.mask!, 'observerIntersection');
    spy.mockClear();

    // 模拟切页：选中节点挂到仍在文档中的新 page 上，observe 会重置滚动
    const newPage = globalThis.document.createElement('div');
    newPage.className = 'magic-ui-page';
    setIdToEl()(newPage, 'page_2');
    page.replaceWith(newPage);
    newPage.appendChild(node);
    expect(node.isConnected).toBe(true);
    stage.renderer!.getMagicApi().onPageElUpdate(newPage);

    expect(spy).toHaveBeenCalledWith(node);
    stage.destroy();
  });

  test('page-el-update 时旧选中节点已卸载则不重新 scrollIntoView', async () => {
    const host = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(host);
    const page = globalThis.document.createElement('div');
    page.className = 'magic-ui-page';
    setIdToEl()(page, 'page_1');
    const node = globalThis.document.createElement('div');
    setIdToEl()(node, 'scroll-node');
    node.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.appendChild(node);

    const stage = new StageCore({
      renderType: RenderType.NATIVE,
      disabledRule: true,
      autoScrollIntoView: true,
      render: async () => page,
    });
    await stage.mount(host);
    mountRuntime(stage);
    await stage.select('scroll-node');

    const spy = vi.spyOn(stage.mask!, 'observerIntersection');
    spy.mockClear();

    // 新页不包含旧选中节点（已随旧页卸载）
    const newPage = globalThis.document.createElement('div');
    newPage.className = 'magic-ui-page';
    setIdToEl()(newPage, 'page_2');
    globalThis.document.body.appendChild(newPage);
    node.remove();
    stage.renderer!.getMagicApi().onPageElUpdate(newPage);

    expect(spy).not.toHaveBeenCalled();
    stage.destroy();
  });

  test('getElementImage / reloadIframe / getAddContainerHighlightClassNameTimeout 代理', async () => {
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const node = globalThis.document.createElement('div');
    setIdToEl()(node, 'img-el');
    page.appendChild(node);
    stage.renderer!.getMagicApi().onRuntimeReady({} as any);
    const img = await stage.getElementImage('img-el', 'png');
    expect(img).toBeDefined();
    expect(stage.getAddContainerHighlightClassNameTimeout(mouseAtOrigin())).toBeUndefined();
    stage.reloadIframe('');
    stage.destroy();
  });

  test('update 后多选节点被替换时重新绑定选中框', async () => {
    vi.useFakeTimers();
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const make = (id: string) => {
      const el = globalThis.document.createElement('div');
      setIdToEl()(el, id);
      el.style.cssText = 'position:static;width:10px;height:10px;';
      page.appendChild(el);
      return el;
    };
    make('a');
    make('b');
    await stage.multiSelect(['a', 'b']);
    const refresh = vi.spyOn(stage.actionManager!, 'updateMoveable');
    await stage.update({ config: { id: 'page_1' } } as any);
    vi.runAllTimers();
    expect(refresh).toHaveBeenCalled();

    page.replaceChildren();
    const nextA = make('a');
    const nextB = make('b');
    await stage.update({ config: { id: 'page_1' } } as any);
    vi.runAllTimers();

    expect(stage.actionManager!.getSelectedElList()).toEqual([nextA, nextB]);
    vi.useRealTimers();
    stage.destroy();
  });

  test('update 后多选里有节点找不到时，仍重绑剩下的', async () => {
    vi.useFakeTimers();
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const make = (id: string) => {
      const el = globalThis.document.createElement('div');
      setIdToEl()(el, id);
      el.style.cssText = 'position:static;width:10px;height:10px;';
      page.appendChild(el);
      return el;
    };
    const a = make('a');
    const b = make('b');
    await stage.multiSelect(['a', 'b']);
    b.remove();
    const selectSpy = vi.spyOn(stage.renderer!, 'select');
    await stage.update({ config: { id: 'page_1' } } as any);
    vi.runAllTimers();
    expect(stage.actionManager!.getSelectedElList()).toEqual([a]);
    expect(selectSpy).toHaveBeenCalledWith(['a']);

    a.remove();
    await stage.update({ config: { id: 'page_1' } } as any);
    vi.runAllTimers();
    expect(stage.actionManager!.getSelectedElList()).toEqual([]);
    vi.useRealTimers();
    stage.destroy();
  });

  test('操作事件从 actionManager 透出', async () => {
    vi.useFakeTimers();
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const node = globalThis.document.createElement('div');
    setIdToEl()(node, 'evt-node');
    node.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.appendChild(node);
    const manager = stage.actionManager!;
    const heard: string[] = [];
    (
      [
        'select',
        'multi-select',
        'dblclick',
        'update',
        'sort',
        'select-parent',
        'rerender',
        'remove',
        'highlight',
        'mousemove',
        'mouseleave',
        'drag-start',
      ] as const
    ).forEach((name) => {
      stage.on(name, () => {
        heard.push(name);
      });
    });

    manager.emit('before-select', node, new MouseEvent('mousedown'));
    manager.emit('select', node, new MouseEvent('mouseup'));
    manager.emit('before-multi-select', [node]);
    manager.emit('multi-select', [node], new MouseEvent('mouseup'));
    manager.emit('dblclick', new MouseEvent('dblclick'));
    manager.emit('update', { data: [], parentEl: null });
    manager.emit('sort', { src: 'evt-node', dist: 'evt-node' });
    manager.emit('select-parent');
    manager.emit('rerender');
    manager.emit('remove', { data: [] });
    manager.emit('highlight', node);
    manager.emit('mousemove', new MouseEvent('mousemove'));
    manager.emit('mouseleave', new MouseEvent('mouseleave'));
    manager.emit('drag-start', {} as any);
    manager.emit('change-to-select', 'evt-node', new MouseEvent('click'));
    manager.emit('multi-update', { data: [], parentEl: null });
    vi.runAllTimers();

    expect(heard).toEqual([
      'select',
      'multi-select',
      'dblclick',
      'update',
      'sort',
      'select-parent',
      'rerender',
      'remove',
      'highlight',
      'mousemove',
      'mouseleave',
      'drag-start',
      'update',
      'select',
    ]);
    vi.useRealTimers();
    stage.destroy();
  });

  test('update 父节点后单选框重新绑到新节点', async () => {
    vi.useFakeTimers();
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const child = globalThis.document.createElement('div');
    setIdToEl()(child, 'child');
    child.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.appendChild(child);
    await stage.select('child');

    child.remove();
    const next = globalThis.document.createElement('div');
    setIdToEl()(next, 'child');
    next.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.appendChild(next);

    await stage.update({ config: { id: 'page_1' } } as any);
    vi.runAllTimers();
    expect(stage.actionManager!.getSelectedEl()).toBe(next);
    vi.useRealTimers();
    stage.destroy();
  });

  test('update 选中元素变更后刷新 moveable', async () => {
    vi.useFakeTimers();
    const { host, page, stage } = createStage();
    await stage.mount(host);
    mountRuntime(stage);
    const node = globalThis.document.createElement('div');
    setIdToEl()(node, 'upd');
    node.style.cssText = 'position:absolute;width:10px;height:10px;';
    page.appendChild(node);
    await stage.select('upd');
    const spy = vi.spyOn(stage.actionManager!, 'updateMoveable');
    await stage.update({ config: { id: 'upd' } } as any);
    vi.runAllTimers();
    expect(spy).toHaveBeenCalled();
    vi.useRealTimers();
    stage.destroy();
  });
  type ResizeWatch = {
    el: Element;
    callback: ResizeObserverCallback;
    connected: boolean;
  };

  const stubResizeObserver = () => {
    const watches: ResizeWatch[] = [];
    const originalResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      private owned: ResizeWatch[] = [];
      constructor(private callback: ResizeObserverCallback) {}
      observe(el: Element) {
        const watch = { el, callback: this.callback, connected: true };
        this.owned.push(watch);
        watches.push(watch);
      }
      unobserve() {}
      disconnect() {
        this.owned.forEach((watch) => {
          watch.connected = false;
        });
      }
    } as any;
    return {
      watches,
      restore: () => {
        globalThis.ResizeObserver = originalResizeObserver;
      },
    };
  };

  const activeWatch = (watches: ResizeWatch[]) => watches.filter((watch) => watch.connected).at(-1);

  test('尺寸异步变化后重新对齐选框（issue #666）', async () => {
    vi.useFakeTimers();
    const { watches, restore } = stubResizeObserver();
    const { host, page, stage } = createStage();

    try {
      await stage.mount(host);
      mountRuntime(stage);

      const node = globalThis.document.createElement('div');
      setIdToEl()(node, 'img-node');
      node.style.cssText = 'position:absolute;';
      let width = 10;
      let height = 10;
      Object.defineProperty(node, 'offsetWidth', { get: () => width });
      Object.defineProperty(node, 'offsetHeight', { get: () => height });
      page.appendChild(node);
      await stage.select('img-node');

      const spy = vi.spyOn(stage.actionManager!, 'updateMoveable');
      await stage.update({ config: { id: 'img-node' } } as any);
      vi.advanceTimersByTime(10);

      const cb = activeWatch(watches)!.callback;
      const before = spy.mock.calls.length;

      // observe 之后下一帧的初始回调上报的是当时尺寸、并不是变化，不能被当成一次刷新
      cb([] as any, {} as any);
      expect(spy.mock.calls.length).toBe(before);

      // 模拟图片加载完成后容器被撑开
      width = 120;
      height = 90;
      cb([] as any, {} as any);

      expect(spy.mock.calls.length).toBeGreaterThan(before);
      expect(spy).toHaveBeenLastCalledWith(node);
    } finally {
      restore();
      vi.useRealTimers();
      stage.destroy();
    }
  });

  test('元素被重绘替换后，后续尺寸变化监听新节点（issue #666）', async () => {
    vi.useFakeTimers();
    const { watches, restore } = stubResizeObserver();
    const { host, page, stage } = createStage();

    try {
      await stage.mount(host);
      mountRuntime(stage);

      const stale = globalThis.document.createElement('div');
      setIdToEl()(stale, 'img-node');
      stale.style.cssText = 'position:absolute;';
      const staleWidth = 10;
      const staleHeight = 10;
      Object.defineProperty(stale, 'offsetWidth', { get: () => staleWidth });
      Object.defineProperty(stale, 'offsetHeight', { get: () => staleHeight });
      page.appendChild(stale);
      await stage.select('img-node');

      const spy = vi.spyOn(stage.actionManager!, 'updateMoveable');
      await stage.update({ config: { id: 'img-node' } } as any);
      vi.advanceTimersByTime(10);

      const staleWatch = activeWatch(watches)!;
      spy.mockClear();

      // 尺寸没变也要改绑，否则新节点下一步撑开没有人听
      const fresh = globalThis.document.createElement('div');
      setIdToEl()(fresh, 'img-node');
      fresh.style.cssText = 'position:absolute;';
      let freshWidth = 10;
      let freshHeight = 10;
      Object.defineProperty(fresh, 'offsetWidth', { get: () => freshWidth });
      Object.defineProperty(fresh, 'offsetHeight', { get: () => freshHeight });
      stale.remove();
      page.appendChild(fresh);

      staleWatch.callback([] as any, {} as any);

      expect(spy).not.toHaveBeenCalled();
      expect(staleWatch.connected).toBe(false);
      const rebound = activeWatch(watches)!;
      expect(rebound.el).toBe(fresh);

      freshWidth = 200;
      freshHeight = 120;
      rebound.callback([] as any, {} as any);

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(fresh);
      expect(spy).not.toHaveBeenCalledWith(stale);

      // 换上来的节点尺寸已经不同：立刻对齐，并改绑到这个节点
      const replaced = globalThis.document.createElement('div');
      setIdToEl()(replaced, 'img-node');
      replaced.style.cssText = 'position:absolute;';
      Object.defineProperty(replaced, 'offsetWidth', { get: () => 240 });
      Object.defineProperty(replaced, 'offsetHeight', { get: () => 160 });
      fresh.remove();
      page.appendChild(replaced);
      spy.mockClear();

      rebound.callback([] as any, {} as any);

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(replaced);
      expect(activeWatch(watches)!.el).toBe(replaced);
    } finally {
      restore();
      vi.useRealTimers();
      stage.destroy();
    }
  });

  test('选中换人后，旧节点的尺寸变化不再刷新选框（issue #666）', async () => {
    vi.useFakeTimers();
    const { watches, restore } = stubResizeObserver();
    const { host, page, stage } = createStage();

    try {
      await stage.mount(host);
      mountRuntime(stage);

      const node = globalThis.document.createElement('div');
      setIdToEl()(node, 'img-node');
      node.style.cssText = 'position:absolute;';
      let width = 10;
      let height = 10;
      Object.defineProperty(node, 'offsetWidth', { get: () => width });
      Object.defineProperty(node, 'offsetHeight', { get: () => height });
      const other = globalThis.document.createElement('div');
      setIdToEl()(other, 'other-node');
      other.style.cssText = 'position:absolute;width:20px;height:20px;';
      page.append(node, other);
      await stage.select('img-node');

      const spy = vi.spyOn(stage.actionManager!, 'updateMoveable');
      await stage.update({ config: { id: 'img-node' } } as any);
      vi.advanceTimersByTime(10);

      const watch = activeWatch(watches)!;
      await stage.select('other-node');
      spy.mockClear();

      expect(watch.connected).toBe(false);
      width = 120;
      height = 90;
      watch.callback([] as any, {} as any);

      expect(spy).not.toHaveBeenCalled();
    } finally {
      restore();
      vi.useRealTimers();
      stage.destroy();
    }
  });

  test('切到多选后，旧节点的尺寸变化不再刷新选框（issue #666）', async () => {
    vi.useFakeTimers();
    const { watches, restore } = stubResizeObserver();
    const { host, page, stage } = createStage();

    try {
      await stage.mount(host);
      mountRuntime(stage);

      const node = globalThis.document.createElement('div');
      setIdToEl()(node, 'img-node');
      node.style.cssText = 'position:absolute;';
      let width = 10;
      let height = 10;
      Object.defineProperty(node, 'offsetWidth', { get: () => width });
      Object.defineProperty(node, 'offsetHeight', { get: () => height });
      const other = globalThis.document.createElement('div');
      setIdToEl()(other, 'other-node');
      other.style.cssText = 'position:absolute;width:20px;height:20px;';
      page.append(node, other);
      await stage.select('img-node');

      const spy = vi.spyOn(stage.actionManager!, 'updateMoveable');
      await stage.update({ config: { id: 'img-node' } } as any);
      vi.advanceTimersByTime(10);

      const watch = activeWatch(watches)!;
      await stage.multiSelect(['img-node', 'other-node']);
      spy.mockClear();

      expect(watch.connected).toBe(false);
      width = 120;
      height = 90;
      watch.callback([] as any, {} as any);

      expect(spy).not.toHaveBeenCalled();
    } finally {
      restore();
      vi.useRealTimers();
      stage.destroy();
    }
  });

  test('拖拽过程中内容尺寸变化不刷新选框（issue #666）', async () => {
    vi.useFakeTimers();
    const { watches, restore } = stubResizeObserver();
    const { host, page, stage } = createStage();

    try {
      await stage.mount(host);
      mountRuntime(stage);

      const node = globalThis.document.createElement('div');
      setIdToEl()(node, 'img-node');
      node.style.cssText = 'position:absolute;';
      let width = 10;
      let height = 10;
      Object.defineProperty(node, 'offsetWidth', { get: () => width });
      Object.defineProperty(node, 'offsetHeight', { get: () => height });
      page.appendChild(node);
      await stage.select('img-node');

      const spy = vi.spyOn(stage.actionManager!, 'updateMoveable');
      await stage.update({ config: { id: 'img-node' } } as any);
      vi.advanceTimersByTime(10);

      const cb = activeWatch(watches)!.callback;
      spy.mockClear();
      const dragStatus = vi.spyOn(stage.actionManager!, 'getDragStatus').mockReturnValue(StageDragStatus.ING);

      width = 80;
      height = 40;
      cb([] as any, {} as any);
      expect(spy).not.toHaveBeenCalled();

      // 手势里已经把尺寸记下来了，松手后同一尺寸不再补一次刷新
      dragStatus.mockReturnValue(StageDragStatus.END);
      cb([] as any, {} as any);
      expect(spy).not.toHaveBeenCalled();

      width = 120;
      height = 90;
      cb([] as any, {} as any);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(node);
    } finally {
      restore();
      vi.useRealTimers();
      stage.destroy();
    }
  });
});
