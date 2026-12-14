/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { EventEmitter } from 'events';

import { SnapdomOptions } from '@zumer/snapdom';
import type { MoveableOptions, OnDragStart } from 'moveable';

import type { Id } from '@tmagic/core';
import { getIdFromEl } from '@tmagic/core';

import ActionManager from './ActionManager';
import { DEFAULT_ZOOM, PAGE_CLASS, SelectStatus, StageDragStatus } from './const';
import StageFlashHighlight from './StageFlashHighlight';
import StageMask from './StageMask';
import StageRender from './StageRender';
import type {
  ActionManagerConfig,
  CoreEvents,
  CustomizeRender,
  GuidesEventData,
  Point,
  RemoveData,
  RemoveEventData,
  Runtime,
  SortEventData,
  StageCoreConfig,
  UpdateData,
  UpdateEventData,
} from './types';

/**
 * 负责管理画布，管理renderer、mask、actionManager三个核心类，并负责统一对外通信，包括提供接口和抛事件
 */
export default class StageCore extends EventEmitter {
  public container?: HTMLDivElement;
  public renderer: StageRender | null = null;
  public mask: StageMask | null = null;
  public actionManager: ActionManager | null = null;
  public flashHighlight: StageFlashHighlight | null = null;

  private pageResizeObserver: ResizeObserver | null = null;
  /** 监听选中元素内容尺寸变化，用于异步内容的选框刷新 */
  private moveableResizeObserver: ResizeObserver | null = null;
  private autoScrollIntoView: boolean | undefined;
  private customizedRender?: CustomizeRender;
  /** 非点击画布选中组件时，是否对选中区域做高亮闪烁提示，默认开启 */
  private disabledFlashTip: boolean;

  constructor(config: StageCoreConfig) {
    super();

    this.autoScrollIntoView = config.autoScrollIntoView;
    this.customizedRender = config.render;
    this.disabledFlashTip = config.disabledFlashTip ?? false;

    this.renderer = new StageRender({
      runtimeUrl: config.runtimeUrl,
      zoom: config.zoom,
      renderType: config.renderType,
      iframeSandbox: config.iframeSandbox,
      customizedRender: async (): Promise<HTMLElement | null | void> => {
        if (this?.customizedRender) {
          return await this.customizedRender(this);
        }
        return null;
      },
    });
    this.mask = new StageMask({
      guidesOptions: config.guidesOptions,
      disabledRule: config.disabledRule,
    });
    this.actionManager = new ActionManager(this.getActionManagerConfig(config));
    this.flashHighlight = new StageFlashHighlight({
      container: this.mask.content,
      updateDragEl: config.updateDragEl,
    });

    this.initRenderEvent();
    this.initActionEvent();
    this.initMaskEvent();
  }

  /**
   * 单选选中元素
   * @param id 选中的id
   */
  public async select(id: Id, event?: MouseEvent, options: { flash?: boolean } = {}): Promise<void> {
    if (!this.renderer) {
      return;
    }

    let el = this.renderer.getTargetElement(id) || null;

    if (!el) {
      el = await new Promise<HTMLElement | null>((resolve) => {
        const observer = new MutationObserver(() => {
          const target = this.renderer?.getTargetElement(id);
          if (target) {
            observer.disconnect();
            clearTimeout(timer);
            resolve(target);
          }
        });

        const body = this.renderer?.getDocument()?.body;
        if (!body) {
          resolve(null);
          return;
        }

        observer.observe(body, { childList: true, subtree: true });

        const timer = setTimeout(() => {
          observer.disconnect();
          resolve(this.renderer?.getTargetElement(id) || null);
        }, 1000);
      });
    }

    if (el === this.actionManager?.getSelectedEl()) return;

    // 选中换人或目标已不存在时，停掉上一个元素的尺寸监听，避免旧节点撑开时去刷新新选中框
    const selectedId = getIdFromEl()(this.actionManager?.getSelectedEl());
    if (!el || (selectedId !== undefined && `${selectedId}` !== `${id}`)) {
      this.clearMoveableResizeObserver();
    }

    await this.renderer?.select([id]);

    if (el) {
      this.mask?.setLayout(el);
    }
    this.actionManager?.select(el, event);

    if (el && (this.autoScrollIntoView || el.dataset.autoScrollIntoView)) {
      this.mask?.observerIntersection(el);
    }

    // 非点击画布选中（如从图层树、面包屑等外部选中，此时没有鼠标事件）时，对选中区域做一次高亮闪烁，帮助用户定位组件
    // 选中页面(mask.page 或带有 magic-ui-page class 的节点)时不做闪烁提示
    const isPage = el === this.mask?.page || el?.className.includes(PAGE_CLASS);
    if (el && !event && options.flash !== false && !this.disabledFlashTip && !isPage) {
      this.flashHighlight?.flash(el);
    }
  }

  /**
   * 多选选中多个元素
   * @param ids 选中元素的id列表
   */
  public async multiSelect(ids: Id[]): Promise<void> {
    const els = ids.map((id) => this.renderer?.getTargetElement(id)).filter((el) => Boolean(el));
    if (els.length === 0) return;

    this.clearMoveableResizeObserver();

    const lastEl = els[els.length - 1];
    // 是否减少了组件选择
    const isReduceSelect = els.length < this.actionManager!.getSelectedElList().length;
    await this.renderer?.select(ids);

    lastEl && this.mask?.setLayout(lastEl);

    this.actionManager?.multiSelect(ids);

    if (lastEl && (this.autoScrollIntoView || lastEl.dataset.autoScrollIntoView) && !isReduceSelect) {
      this.mask?.observerIntersection(lastEl);
    }
  }

  /**
   * 高亮选中元素
   * @param el 要高亮的元素
   */
  public highlight(id: Id): void {
    this.actionManager?.highlight(id);
  }

  public clearHighlight(): void {
    this.actionManager?.clearHighlight();
  }

  /**
   * 更新组件
   * @param data 更新组件的数据
   */
  public async update(data: UpdateData): Promise<void> {
    await this.renderer?.update(data);
    // 通过setTimeout等画布中组件完成渲染更新。流式排序会换掉子节点，多选框要按 id 重新绑
    setTimeout(() => {
      if (this.rebindMultiSelection()) return;
      this.rebindSingleSelection();
    });
  }

  /**
   * 往画布增加一个组件
   * @param data 组件信息数据
   */
  public async add(data: UpdateData): Promise<void> {
    return await this.renderer?.add(data);
  }

  /**
   * 从画布删除一个组件
   * @param data 组件信息数据
   */
  public async remove(data: RemoveData): Promise<void> {
    return await this.renderer?.remove(data);
  }

  public setZoom(zoom: number = DEFAULT_ZOOM): void {
    this.renderer?.setZoom(zoom);
  }

  /**
   * 挂载Dom节点
   * @param el 将stage挂载到该Dom节点上
   */
  public async mount(el: HTMLDivElement) {
    this.container = el;
    const { mask, renderer } = this;

    await renderer?.mount(el);
    mask?.mount(el);

    this.emit('mounted');
  }

  /**
   * 清空所有参考线
   */
  public clearGuides() {
    this.mask?.clearGuides();
    this.actionManager?.clearGuides();
  }

  /**
   * @deprecated 废弃接口，建议用delayedMarkContainer代替
   */
  public getAddContainerHighlightClassNameTimeout(
    event: MouseEvent,
    excludeElList: Element[] = [],
  ): NodeJS.Timeout | undefined {
    return this.delayedMarkContainer(event, excludeElList);
  }

  /**
   * 鼠标拖拽着元素，在容器上方悬停，延迟一段时间后，对容器进行标记，如果悬停时间够长将标记成功，悬停时间短，调用方通过返回的timeoutId取消标记
   * 标记的作用：1、高亮容器，给用户一个加入容器的交互感知；2、释放鼠标后，通过标记的标志找到要加入的容器
   * @param event 鼠标事件
   * @param excludeElList 计算鼠标所在容器时要排除的元素列表
   * @param isAdd 当前操作是否为新增组件（从组件列表拖入），开启 containerHighlightAddOnly 时只有新增才会标记
   * @returns timeoutId，调用方在鼠标移走时要取消该timeout，阻止标记
   */
  public delayedMarkContainer(
    event: MouseEvent,
    excludeElList: Element[] = [],
    isAdd = false,
  ): NodeJS.Timeout | undefined {
    return this.actionManager?.delayedMarkContainer(event, excludeElList, isAdd);
  }

  public getMoveableOption<K extends keyof MoveableOptions>(key: K): MoveableOptions[K] | undefined {
    return this.actionManager?.getMoveableOption(key);
  }

  public getDragStatus() {
    return this.actionManager?.getDragStatus();
  }

  public disableMultiSelect() {
    this.actionManager?.disableMultiSelect();
  }

  public enableMultiSelect() {
    this.actionManager?.enableMultiSelect();
  }

  /**
   * 设置是否始终启用多选模式（无需按住 Ctrl/Meta）。
   * 当多选被 `disabledMultiSelect` 禁用时，本方法不会启用多选。
   */
  public setAlwaysMultiSelect(value: boolean) {
    this.actionManager?.setAlwaysMultiSelect(value);
  }

  public reloadIframe(url: string) {
    this.renderer?.reloadIframe(url);
  }

  /**
   * 将指定id的dom元素生成为图片
   */
  public async getElementImage(
    id: Id,
    type: 'download' | 'raw' | 'svg' | 'canvas' | 'png' | 'jpeg' | 'webp' | 'blob' = 'png',
    options: SnapdomOptions = {},
  ) {
    if (!this.renderer) {
      throw new Error('Renderer is not initialized');
    }

    return this.renderer.getElementImage(id, type, options);
  }

  /**
   * 销毁实例
   */
  public destroy(): void {
    const { mask, renderer, actionManager, flashHighlight, pageResizeObserver } = this;

    renderer?.destroy();
    mask?.destroy();
    actionManager?.destroy();
    flashHighlight?.destroy();
    pageResizeObserver?.disconnect();
    this.clearMoveableResizeObserver();

    this.removeAllListeners();

    this.container = undefined;
    this.renderer = null;
    this.mask = null;
    this.actionManager = null;
    this.flashHighlight = null;
    this.pageResizeObserver = null;
  }

  public on<Name extends keyof CoreEvents, Param extends CoreEvents[Name]>(
    eventName: Name,
    listener: (...args: Param) => void | Promise<void>,
  ) {
    return super.on(eventName, listener as any);
  }

  public emit<Name extends keyof CoreEvents, Param extends CoreEvents[Name]>(eventName: Name, ...args: Param) {
    return super.emit(eventName, ...args);
  }

  private clearMoveableResizeObserver(): void {
    this.moveableResizeObserver?.disconnect();
    this.moveableResizeObserver = null;
  }

  /**
   * 选中元素的内容尺寸变化后重新对齐选框。
   *
   * 组件更新后内容尺寸不一定在本轮同步渲染就确定：图片要等加载完成才会把容器撑开，
   * 视频、字体同理。只调用一次 updateMoveable 会量到旧尺寸，选框停在旧大小上。
   * 内容可能分多步撑开，所以保持监听，直到选中换人、切到多选或销毁。
   * 用户拖拽改尺寸时只记下新尺寸，不在手势中途刷新选框。
   */
  private updateMoveableOnResize(el: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    this.clearMoveableResizeObserver();

    const sizeOf = (target: HTMLElement) => `${target.offsetWidth}x${target.offsetHeight}`;
    const observedId = getIdFromEl()(el);
    // observe() 之后下一帧必然有一次初始回调，上报的是当时尺寸、并不是变化。
    // 先记下起始尺寸，回调里尺寸没变就直接返回，避免把这次初始回调当成内容撑开。
    let size = sizeOf(el);

    const dragging = () => {
      const status = this.actionManager?.getDragStatus();
      return status === StageDragStatus.START || status === StageDragStatus.ING;
    };

    this.moveableResizeObserver = new ResizeObserver(() => {
      // 多选不走这条单选监听。multiSelect 不会清掉 selectedEl，只断 observer 挡不住已经排进来的回调
      if (this.actionManager?.getSelectedElList().length) {
        this.clearMoveableResizeObserver();
        return;
      }

      const selectedId = getIdFromEl()(this.actionManager?.getSelectedEl());
      // 选中已经换人、清空，或当前 id 对不上正在监听的元素：停掉，避免刷到别的组件上
      if (!selectedId || selectedId !== observedId) {
        this.clearMoveableResizeObserver();
        return;
      }

      const current = this.renderer?.getTargetElement(selectedId);
      if (!current) {
        this.clearMoveableResizeObserver();
        return;
      }

      const next = sizeOf(current);
      // 同 id 的节点被重绘换掉后，监听还停在旧节点上，后续撑开收不到。改绑到当前节点。
      if (current !== el) {
        const changed = next !== size;
        this.updateMoveableOnResize(current);
        if (changed && !dragging()) {
          this.mask?.setLayout(current);
          this.actionManager?.updateMoveable(current);
        }
        return;
      }

      if (next === size) {
        return;
      }
      size = next;
      if (dragging()) {
        return;
      }

      this.mask?.setLayout(current);
      this.actionManager?.updateMoveable(current);
    });
    this.moveableResizeObserver.observe(el);
  }

  /**
   * 监听页面大小变化
   */
  private observePageResize(page: HTMLElement): void {
    if (this.pageResizeObserver) {
      this.pageResizeObserver.disconnect();
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.pageResizeObserver = new ResizeObserver((entries) => {
        this.mask?.pageResize(entries);
        this.actionManager?.updateMoveable();
      });

      this.pageResizeObserver.observe(page);
    }
  }

  /**
   * page-el-update 后，若当前选中节点仍在新页面文档中且需要自动滚动，则重新触发 scrollIntoView
   */
  private scrollSelectedIntoViewAfterPageUpdate(): void {
    const selected = this.actionManager?.getSelectedEl();
    if (!selected?.isConnected) return;
    if (!(this.autoScrollIntoView || selected.dataset.autoScrollIntoView)) return;

    this.mask?.observerIntersection(selected);
  }

  private getActionManagerConfig(config: StageCoreConfig): ActionManagerConfig {
    const actionManagerConfig: ActionManagerConfig = {
      containerHighlightClassName: config.containerHighlightClassName,
      containerHighlightDuration: config.containerHighlightDuration,
      containerHighlightType: config.containerHighlightType,
      containerHighlightAddOnly: config.containerHighlightAddOnly,
      moveableOptions: config.moveableOptions,
      container: this.mask!.content,
      disabledDragStart: config.disabledDragStart,
      disabledMultiSelect: config.disabledMultiSelect,
      alwaysMultiSelect: config.alwaysMultiSelect,
      canSelect: config.canSelect,
      isContainer: config.isContainer,
      canDropIn: config.canDropIn,
      updateDragEl: config.updateDragEl,
      getRootContainer: () => this.container,
      getRenderDocument: () => this.renderer!.getDocument(),
      getTargetElement: (id: Id) => this.renderer!.getTargetElement(id),
      getElementsFromPoint: (point: Point) => this.renderer!.getElementsFromPoint(point),
    };

    return actionManagerConfig;
  }

  private initRenderEvent(): void {
    this.renderer?.on('runtime-ready', (runtime: Runtime) => {
      this.emit('runtime-ready', runtime);
    });
    this.renderer?.on('page-el-update', (el: HTMLElement) => {
      this.mask?.observe(el);
      this.observePageResize(el);

      // observe 切页时会重置滚动；若 select + scrollIntoView 已先完成，这里对仍挂载的选中节点
      // 重新触发一次，避免滚动被打回顶部
      this.scrollSelectedIntoViewAfterPageUpdate();

      this.emit('page-el-update', el);
    });
  }

  private initMaskEvent(): void {
    this.mask?.on('change-guides', (data: GuidesEventData) => {
      this.actionManager?.setGuidelines(data.type, data.guides);
      this.emit('change-guides', data);
    });
  }

  /**
   * 多选节点已被替换时，用新的 DOM 重新挂上选中框。
   * 返回 true 表示当前处于多选，单选的刷新逻辑不用再走。
   */
  private rebindMultiSelection(): boolean {
    const manager = this.actionManager;
    const selectedList = manager?.getSelectedElList() ?? [];
    if (!manager || selectedList.length === 0) return false;

    const ids = selectedList.map((el) => getIdFromEl()(el)).filter((id): id is string => Boolean(id));
    if (ids.length === 0) return true;

    const fresh = ids
      .map((id) => ({ id, el: this.renderer?.getTargetElement(id) ?? null }))
      .filter((item): item is { id: string; el: HTMLElement } => Boolean(item.el));
    if (fresh.length === 0) {
      manager.clearSelectStatus(SelectStatus.MULTI_SELECT);
      return true;
    }

    const currentById = new Map(
      selectedList.flatMap((el) => {
        const id = getIdFromEl()(el);
        return id ? [[id, el] as const] : [];
      }),
    );
    const replaced =
      fresh.length !== ids.length || fresh.some(({ id, el }) => currentById.get(id) !== el || !el.isConnected);
    if (replaced) {
      const freshIds = fresh.map((item) => item.id);
      void this.renderer?.select(freshIds);
      manager.multiSelect(freshIds);
    } else {
      manager.updateMoveable();
    }
    return true;
  }

  /** 父节点重绘后，按当前选中 id 把单选框绑到新节点上 */
  private rebindSingleSelection(): void {
    const manager = this.actionManager;
    if (!manager) return;

    const selectedId = getIdFromEl()(manager.getSelectedEl());
    if (!selectedId) return;

    const el = this.renderer?.getTargetElement(selectedId);
    if (!el || !manager.isSelectedEl(el)) return;

    this.mask?.setLayout(el);
    manager.setSelectedEl(el);
    manager.updateMoveable(el);
    // 内容尺寸可能不是本轮同步渲染就确定的（例如图片 setAttribute 后才开始加载，
    // 加载完成才会撑开容器）。此时上面的 updateMoveable 量到的仍是旧尺寸，
    // 选框会一直停留在旧大小。这里再监听一次该元素的尺寸变化，变化后重新对齐。
    this.updateMoveableOnResize(el);
  }

  /**
   * 初始化操作相关事件监听
   */
  private initActionEvent(): void {
    this.initActionManagerEvent();
    this.initDrEvent();
    this.initMulDrEvent();
    this.initHighlightEvent();
    this.initMouseEvent();
  }

  /**
   * 初始化ActionManager类本身抛出来的事件监听
   */
  private initActionManagerEvent(): void {
    this.actionManager
      ?.on('before-select', (el: HTMLElement, event?: MouseEvent) => {
        const id = getIdFromEl()(el);
        id && this.select(id, event);
      })
      .on('select', (selectedEl: HTMLElement, event: MouseEvent) => {
        this.emit('select', selectedEl, event);
      })
      .on('before-multi-select', (els: HTMLElement[]) => {
        this.multiSelect(els.map((el) => getIdFromEl()(el)).filter((id) => Boolean(id)) as string[]);
      })
      .on('multi-select', (selectedElList: HTMLElement[], event: MouseEvent) => {
        this.emit('multi-select', selectedElList, event);
      })
      .on('dblclick', (event: MouseEvent) => {
        this.emit('dblclick', event);
      });
  }

  /**
   * 初始化DragResize类通过ActionManager抛出来的事件监听
   */
  private initDrEvent(): void {
    this.actionManager
      ?.on('update', (data: UpdateEventData) => {
        this.emit('update', data);
      })
      .on('sort', (data: SortEventData) => {
        this.emit('sort', data);
      })
      .on('select-parent', () => {
        this.emit('select-parent');
      })
      .on('rerender', () => {
        this.emit('rerender');
      })
      .on('remove', (data: RemoveEventData) => {
        this.emit('remove', data);
      });
  }

  /**
   * 初始化MultiDragResize类通过ActionManager抛出来的事件监听
   */
  private initMulDrEvent(): void {
    this.actionManager
      // 多选切换到单选
      ?.on('change-to-select', (id: Id, e: MouseEvent) => {
        this.select(id);
        // 先保证画布内完成渲染，再通知外部更新
        setTimeout(() => {
          const el = this.renderer?.getTargetElement(id);
          el && this.emit('select', el, e);
        });
      })
      .on('multi-update', (data: UpdateEventData) => {
        this.emit('update', data);
      });
  }

  /**
   * 初始化Highlight类通过ActionManager抛出来的事件监听
   */
  private initHighlightEvent(): void {
    this.actionManager?.on('highlight', (highlightEl: HTMLElement) => {
      this.emit('highlight', highlightEl);
    });
  }

  /**
   * 初始化Highlight类通过ActionManager抛出来的事件监听
   */
  private initMouseEvent(): void {
    this.actionManager
      ?.on('mousemove', (event: MouseEvent) => {
        this.emit('mousemove', event);
      })
      .on('mouseleave', (event: MouseEvent) => {
        this.emit('mouseleave', event);
      })
      .on('drag-start', (e: OnDragStart) => {
        this.emit('drag-start', e);
      });
  }
}
