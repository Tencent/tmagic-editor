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

import type {
  OnDrag,
  OnDragGroup,
  OnDragGroupStart,
  OnDragStart,
  OnResize,
  OnResizeGroup,
  OnResizeGroupStart,
  OnResizeStart,
  OnRotate,
  OnRotateStart,
  OnScale,
  OnScaleStart,
} from 'moveable';
import MoveableHelper from 'moveable-helper';

import { calcValueByFontsize, getIdFromEl, setIdToEl } from '@tmagic/core';

import { DRAG_EL_ID_PREFIX, GHOST_EL_ID_PREFIX, Mode, SORT_INDICATOR_EL_ID_PREFIX, ZIndex } from './const';
import TargetShadow from './TargetShadow';
import type { DragResizeHelperConfig, Rect, TargetElement } from './types';
import {
  getAbsolutePosition,
  getBorderWidth,
  getFlowAxis,
  getMarginValue,
  getOffset,
  pickFlowEdge,
  resolveSortInsertion,
} from './util';

/** 插入线厚度。线心压在边上，和常见的 drop indicator 一样 */
const SORT_INDICATOR_SIZE = 2;
/** 线起点的圆点，用来分辨横线和竖线 */
const SORT_INDICATOR_TERMINAL = 8;
/** 实心红，和蓝色选中框分开 */
const SORT_INDICATOR_COLOR = '#ff4d4f';

/**
 * 拖拽/改变大小等操作发生时，moveable会抛出各种状态事件，DragResizeHelper负责响应这些事件，对目标节点target和拖拽节点targetShadow进行修改；
 * 其中目标节点是DragResizeHelper直接改的，targetShadow作为直接被操作的拖拽框，是调用moveableHelper改的；
 * 有个特殊情况是流式布局下，moveableHelper不支持，targetShadow也是DragResizeHelper直接改的
 */
export default class DragResizeHelper {
  /** 目标节点在蒙层上的占位节点，用于跟鼠标交互，避免鼠标事件直接作用到目标节点 */
  private targetShadow: TargetShadow;
  /** 要操作的原始目标节点 */
  private target: HTMLElement | null = null;
  /** 多选:目标节点组 */
  private targetList: HTMLElement[] = [];
  /** 响应拖拽的状态事件，修改绝对定位布局下targetShadow的dom。
   * MoveableHelper里面的方法是成员属性，如果DragResizeHelper用继承的方式将无法通过super去调这些方法 */
  private moveableHelper: MoveableHelper;
  /** 流式布局下，目标节点的镜像节点。多选时是组的第一或最后一个 */
  private ghostEl: HTMLElement | undefined;
  /** 多选流式拖动时，按文档顺序排列的选中项及其拖动前位置 */
  private flowEdges: { el: HTMLElement; left: number; top: number }[] = [];
  /** 当前用来画插入线的那一头 */
  private probeEl: HTMLElement | undefined;
  /** 流式布局拖动时，标出即将插入位置的指示线 */
  private sortIndicatorEl: HTMLElement | undefined;
  /** 用于记录节点被改变前的位置 */
  private frameSnapShot = {
    left: 0,
    top: 0,
  };
  /** 多选模式下的多个节点 */
  private framesSnapShot: { left: number; top: number; id: string }[] = [];
  /** 布局方式：流式布局、绝对定位、固定定位 */
  private mode: Mode = Mode.ABSOLUTE;

  constructor(config: DragResizeHelperConfig) {
    this.moveableHelper = MoveableHelper.create({
      useBeforeRender: true,
      useRender: false,
      createAuto: true,
    });

    this.targetShadow = new TargetShadow({
      container: config.container,
      updateDragEl: config.updateDragEl,
      zIndex: ZIndex.DRAG_EL,
      idPrefix: DRAG_EL_ID_PREFIX,
    });
  }

  public destroy(): void {
    this.target = null;
    this.targetList = [];
    this.targetShadow.destroy();
    this.destroyGhostEl();
    this.moveableHelper.clear();
  }

  public destroyShadowEl(): void {
    this.targetShadow.destroyEl();
  }

  public getShadowEl(): TargetElement | undefined {
    return this.targetShadow.el;
  }

  public updateShadowEl(el: HTMLElement): void {
    this.destroyGhostEl();
    this.target = el;
    const shadow = this.targetShadow.update(el);

    // Moveable 读的是拖拽框的尺寸限制。它的宽高取自 clientWidth / clientHeight，
    // 需要把组件的 CSS 边界换算到含内边距、不含边框的尺寸。
    const style = getComputedStyle(el);
    const borderBox = style.boxSizing === 'border-box';
    const offset = (first: string, second: string) => (parseFloat(first) || 0) + (parseFloat(second) || 0);
    const horizontal = borderBox
      ? -offset(style.borderLeftWidth, style.borderRightWidth)
      : offset(style.paddingLeft, style.paddingRight);
    const vertical = borderBox
      ? -offset(style.borderTopWidth, style.borderBottomWidth)
      : offset(style.paddingTop, style.paddingBottom);

    for (const key of ['minWidth', 'maxWidth', 'minHeight', 'maxHeight'] as const) {
      // 百分比在 iframe 和编辑器中的参照物不同。保留 updateDragEl 指定的限制。
      if (shadow.style[key] || !style[key].endsWith('px')) continue;
      const delta = key.endsWith('Width') ? horizontal : vertical;
      shadow.style[key] = `${Math.max(0, parseFloat(style[key]) + delta)}px`;
    }
  }

  public setMode(mode: Mode): void {
    this.mode = mode;
  }

  /**
   * 改变大小事件开始
   * @param e 包含了拖拽节点的dom，moveableHelper会直接修改拖拽节点
   */
  public onResizeStart(e: OnResizeStart): void {
    this.moveableHelper.onResizeStart(e);

    this.frameSnapShot.top = this.target!.offsetTop;
    this.frameSnapShot.left = this.target!.offsetLeft;
  }

  public onResize(e: OnResize): void {
    const { width, height, drag } = e;
    const { beforeTranslate } = drag;
    // 流式布局
    if (this.mode === Mode.SORTABLE) {
      this.target!.style.top = '0px';
      if (this.targetShadow.el) {
        this.targetShadow.el.style.width = `${width}px`;
        this.targetShadow.el.style.height = `${height}px`;
      }
    } else {
      this.moveableHelper.onResize(e);
      const { marginLeft, marginTop } = getMarginValue(this.target!);
      this.target!.style.left = `${this.frameSnapShot.left + beforeTranslate[0] - marginLeft}px`;
      this.target!.style.top = `${this.frameSnapShot.top + beforeTranslate[1] - marginTop}px`;
    }

    const { borderLeftWidth, borderRightWidth, borderTopWidth, borderBottomWidth } = getBorderWidth(this.target!);

    this.target!.style.width = `${width + borderLeftWidth + borderRightWidth}px`;
    this.target!.style.height = `${height + borderTopWidth + borderBottomWidth}px`;
  }

  public onDragStart(e: OnDragStart): void {
    this.moveableHelper.onDragStart(e);

    if (this.mode === Mode.SORTABLE) {
      this.ghostEl = this.generateGhostEl(this.target!);
    }

    this.frameSnapShot.top = this.target!.offsetTop;
    this.frameSnapShot.left = this.target!.offsetLeft;
  }

  public onDrag(e: OnDrag): void {
    // 流式布局
    if (this.ghostEl) {
      const axis = getFlowAxis(this.target);
      if (axis !== 'vertical') {
        this.ghostEl.style.left = `${this.frameSnapShot.left + e.beforeTranslate[0]}px`;
      }
      if (axis !== 'horizontal') {
        this.ghostEl.style.top = `${this.frameSnapShot.top + e.beforeTranslate[1]}px`;
      }
      this.updateSortIndicator();
      return;
    }

    this.moveableHelper.onDrag(e);

    const { marginLeft, marginTop } = getMarginValue(this.target!);

    this.target!.style.left = `${this.frameSnapShot.left + e.beforeTranslate[0] - marginLeft}px`;
    this.target!.style.top = `${this.frameSnapShot.top + e.beforeTranslate[1] - marginTop}px`;
  }

  public onRotateStart(e: OnRotateStart): void {
    this.moveableHelper.onRotateStart(e);
  }

  public onRotate(e: OnRotate): void {
    this.moveableHelper.onRotate(e);
    const frame = this.moveableHelper.getFrame(e.target);
    this.target!.style.transform = frame?.toCSSObject().transform || '';
  }

  public onScaleStart(e: OnScaleStart): void {
    this.moveableHelper.onScaleStart(e);
  }

  public onScale(e: OnScale): void {
    this.moveableHelper.onScale(e);
    const frame = this.moveableHelper.getFrame(e.target);
    this.target!.style.transform = frame?.toCSSObject().transform || '';
  }

  public getGhostEl(): HTMLElement | undefined {
    return this.ghostEl;
  }

  public getGhostEls(): HTMLElement[] {
    return this.ghostEl ? [this.ghostEl] : [];
  }

  public getFlowProbeEl(): HTMLElement | undefined {
    return this.probeEl;
  }

  public destroyGhostEl(): void {
    this.ghostEl?.remove();
    this.ghostEl = undefined;
    this.probeEl = undefined;
    this.flowEdges = [];
    this.destroySortIndicator();
  }

  public clear(): void {
    this.moveableHelper.clear();
  }

  public getFrame(el: HTMLElement | SVGElement): ReturnType<MoveableHelper['getFrame']> {
    return this.moveableHelper.getFrame(el);
  }

  public getShadowEls(): TargetElement[] {
    return this.targetShadow.els;
  }

  public updateGroup(els: HTMLElement[]): void {
    this.targetList = els;
    this.framesSnapShot = [];
    this.targetShadow.updateGroup(els);
  }

  public setTargetList(targetList: HTMLElement[]): void {
    this.targetList = targetList;
  }

  public clearMultiSelectStatus(): void {
    this.targetList = [];
    this.targetShadow.destroyEls();
  }

  public onResizeGroupStart(e: OnResizeGroupStart): void {
    const { events } = e;
    this.moveableHelper.onResizeGroupStart(e);
    this.setFramesSnapShot(events);
  }

  /**
   * 多选状态下通过拖拽边框改变大小，所有选中组件会一起改变大小
   */
  public onResizeGroup(e: OnResizeGroup): void {
    const { events } = e;

    this.moveableHelper.onResizeGroup(e);

    // 拖动过程更新
    events.forEach((ev) => {
      const { width, height, beforeTranslate } = ev.drag;
      const frameSnapShot = this.framesSnapShot.find(
        (frameItem) => frameItem.id === getIdFromEl()(ev.target)?.replace(DRAG_EL_ID_PREFIX, ''),
      );
      if (!frameSnapShot) return;
      const targeEl = this.targetList.find(
        (targetItem) => getIdFromEl()(targetItem) === getIdFromEl()(ev.target)?.replace(DRAG_EL_ID_PREFIX, ''),
      );
      if (!targeEl) return;
      // 元素与其所属组同时加入多选列表时，只更新父元素
      const isParentIncluded = this.targetList.find(
        (targetItem) => getIdFromEl()(targetItem) === getIdFromEl()(targeEl.parentElement),
      );

      // 流式布局忽略 left/top，写上会把 relative 节点拖离文档流
      if (!isParentIncluded && this.mode !== Mode.SORTABLE) {
        const { marginLeft, marginTop } = getMarginValue(targeEl);
        targeEl.style.left = `${frameSnapShot.left + beforeTranslate[0] - marginLeft}px`;
        targeEl.style.top = `${frameSnapShot.top + beforeTranslate[1] - marginTop}px`;
      }

      // 更新页面元素大小
      targeEl.style.width = `${width}px`;
      targeEl.style.height = `${height}px`;
    });
  }

  public onDragGroupStart(e: OnDragGroupStart): void {
    this.moveableHelper.onDragGroupStart(e);

    const { events } = e;
    // 记录拖动前快照
    this.setFramesSnapShot(events);

    if (this.mode !== Mode.SORTABLE) return;

    // 往前拖跟第一个选中项，往后拖跟最后一个。抓住组里的哪一个不影响落点
    const ordered = this.orderedFlowTargets();
    if (!ordered.length) return;
    this.flowEdges = ordered.map((el) => ({ el, left: el.offsetLeft, top: el.offsetTop }));
    // dragStart 还没有位移，beforeTranslate 只存在于后续的 OnDrag
    this.syncFlowGhost([0, 0]);
  }

  public onDragGroup(e: OnDragGroup): void {
    if (this.mode === Mode.SORTABLE) {
      this.syncFlowGhost(e.events?.[0]?.beforeTranslate ?? [0, 0]);
      return;
    }

    this.moveableHelper.onDragGroup(e);

    const { events } = e;
    // 拖动过程更新
    events.forEach((ev) => {
      const frameSnapShot = this.framesSnapShot.find(
        (frameItem) =>
          getIdFromEl()(ev.target)?.startsWith(DRAG_EL_ID_PREFIX) && getIdFromEl()(ev.target)?.endsWith(frameItem.id),
      );
      if (!frameSnapShot) return;

      const findTargetElFuctin = (targetItem: HTMLElement) => {
        const getId = getIdFromEl();
        const targetId = getId(ev.target);
        const targetItemId = getId(targetItem);
        return targetId?.startsWith(DRAG_EL_ID_PREFIX) && targetItemId && targetId?.endsWith(targetItemId);
      };

      const targeEl = this.targetList.find(findTargetElFuctin);

      if (!targeEl) return;

      // 元素与其所属组同时加入多选列表时，只更新父元素
      const isParentIncluded = this.targetList.find(
        (targetItem) => getIdFromEl()(targetItem) === getIdFromEl()(targeEl.parentElement),
      );
      if (!isParentIncluded) {
        // 更新页面元素位置
        const { marginLeft, marginTop } = getMarginValue(targeEl);
        targeEl.style.left = `${frameSnapShot.left + ev.beforeTranslate[0] - marginLeft}px`;
        targeEl.style.top = `${frameSnapShot.top + ev.beforeTranslate[1] - marginTop}px`;
      }
    });
  }

  public getUpdatedElRect(el: HTMLElement, parentEl: HTMLElement | null, doc: Document): Rect {
    const offset = this.mode === Mode.SORTABLE ? { left: 0, top: 0 } : { left: el.offsetLeft, top: el.offsetTop };

    const { marginLeft, marginTop } = getMarginValue(el);

    let left = calcValueByFontsize(doc, offset.left) - marginLeft;
    let top = calcValueByFontsize(doc, offset.top) - marginTop;

    const { borderLeftWidth, borderRightWidth, borderTopWidth, borderBottomWidth } = getBorderWidth(el);

    const width = calcValueByFontsize(doc, el.clientWidth + borderLeftWidth + borderRightWidth);
    const height = calcValueByFontsize(doc, el.clientHeight + borderTopWidth + borderBottomWidth);

    let shadowEl = this.getShadowEl();
    const shadowEls = this.getShadowEls();

    if (shadowEls.length) {
      shadowEl = shadowEls.find((item) => getIdFromEl()(item)?.endsWith(getIdFromEl()(el) || ''));
    }

    if (parentEl && this.mode === Mode.ABSOLUTE && shadowEl) {
      const targetShadowHtmlEl = shadowEl as HTMLElement;
      const targetShadowElOffsetLeft = targetShadowHtmlEl.offsetLeft || 0;
      const targetShadowElOffsetTop = targetShadowHtmlEl.offsetTop || 0;

      const frame = this.getFrame(shadowEl);

      const [translateX, translateY] = frame?.properties.transform.translate.value;
      const { left: parentLeft, top: parentTop } = getOffset(parentEl);

      left =
        calcValueByFontsize(doc, targetShadowElOffsetLeft) +
        parseFloat(translateX) -
        calcValueByFontsize(doc, parentLeft);
      top =
        calcValueByFontsize(doc, targetShadowElOffsetTop) +
        parseFloat(translateY) -
        calcValueByFontsize(doc, parentTop);
    }

    return { width, height, left, top };
  }

  /**
   * 多选状态设置多个节点的快照
   */
  private setFramesSnapShot(events: OnDragStart[] | OnResizeStart[]): void {
    // 同一组被选中的目标元素多次拖拽和改变大小会触发多次setFramesSnapShot，只有第一次可以设置成功
    if (this.framesSnapShot.length > 0) return;
    // 记录拖动前快照
    events.forEach((ev) => {
      // 实际目标元素
      const matchEventTarget = this.targetList.find(
        (targetItem) =>
          getIdFromEl()(ev.target)?.startsWith(DRAG_EL_ID_PREFIX) &&
          getIdFromEl()(ev.target)?.endsWith(getIdFromEl()(targetItem) || ''),
      );
      if (!matchEventTarget) return;

      const id = getIdFromEl()(matchEventTarget);
      id &&
        this.framesSnapShot.push({
          left: matchEventTarget.offsetLeft,
          top: matchEventTarget.offsetTop,
          id,
        });
    });
  }

  /** 同一父节点下的选中项，按文档顺序 */
  private orderedFlowTargets(): HTMLElement[] {
    const parent = this.targetList.find((el) => el.parentElement)?.parentElement;
    if (!parent) return [...this.targetList];
    return Array.from(parent.children).filter((child): child is HTMLElement =>
      this.targetList.includes(child as HTMLElement),
    );
  }

  /** 按拖动方向把镜像放到选中组的第一或最后一个节点上 */
  private syncFlowGhost(translate: number[]): void {
    const probe = pickFlowEdge(
      this.flowEdges.map((item) => item.el),
      translate[0] || 0,
      translate[1] || 0,
    );
    const origin = this.flowEdges.find((item) => item.el === probe);
    if (!probe || !origin) return;

    if (this.probeEl !== probe) {
      this.ghostEl?.remove();
      this.ghostEl = undefined;
      this.destroySortIndicator();
      this.ghostEl = this.appendGhostEl(probe);
      this.probeEl = probe;
      this.target = probe;
    }

    const axis = getFlowAxis(probe);
    if (axis !== 'vertical') this.ghostEl!.style.left = `${origin.left + (translate[0] || 0)}px`;
    if (axis !== 'horizontal') this.ghostEl!.style.top = `${origin.top + (translate[1] || 0)}px`;
    this.frameSnapShot.left = origin.left;
    this.frameSnapShot.top = origin.top;
    this.updateSortIndicator();
  }

  /**
   * 拖动过程中按预览中心画插入线。原节点保持不动。
   * 横线贴在上沿或下沿，表示换行插入；竖线贴在左沿或右沿，表示同一行插入。
   */
  private updateSortIndicator(): void {
    const { target, ghostEl } = this;
    if (!target || !ghostEl) return;

    const { anchor, edge } = resolveSortInsertion(ghostEl, target);
    if (!anchor || !edge) {
      this.destroySortIndicator();
      return;
    }

    this.renderSortIndicator(anchor, edge);
  }

  private renderSortIndicator(anchor: HTMLElement, edge: 'top' | 'bottom' | 'left' | 'right'): void {
    const indicator = this.sortIndicatorEl ?? anchor.ownerDocument.createElement('div');
    this.sortIndicatorEl = indicator;
    setIdToEl()(indicator, `${SORT_INDICATOR_EL_ID_PREFIX}${getIdFromEl()(anchor) || ''}`);
    indicator.dataset.sortEdge = edge;

    const { top, left } = getAbsolutePosition(anchor, getOffset(anchor));
    const beside = edge === 'left' || edge === 'right';
    const half = SORT_INDICATOR_SIZE / 2;
    let lineLeft = left;
    let lineTop = top - half;
    if (edge === 'bottom') lineTop = top + anchor.clientHeight - half;
    if (edge === 'left') lineLeft = left - half;
    if (edge === 'right') lineLeft = left + anchor.clientWidth - half;
    // 线心压在边外侧。贴着画布左沿或上沿时会画出容器，收到可见区域内
    if (lineLeft < 0) lineLeft = 0;
    if (lineTop < 0) lineTop = 0;
    const lineWidth = beside ? SORT_INDICATOR_SIZE : anchor.clientWidth;
    const lineHeight = beside ? anchor.clientHeight : SORT_INDICATOR_SIZE;
    indicator.style.cssText = `
      position: absolute;
      z-index: ${ZIndex.SORT_INDICATOR};
      left: ${lineLeft}px;
      top: ${lineTop}px;
      width: ${lineWidth}px;
      height: ${lineHeight}px;
      margin: 0;
      padding: 0;
      border-radius: ${half}px;
      background: ${SORT_INDICATOR_COLOR};
      pointer-events: none;
      box-sizing: border-box;
    `;

    const terminal = (indicator.firstElementChild as HTMLElement | null) ?? anchor.ownerDocument.createElement('div');
    const overhang = (SORT_INDICATOR_SIZE - SORT_INDICATOR_TERMINAL) / 2;
    let terminalLeft = overhang;
    let terminalTop = overhang;
    if (lineLeft + terminalLeft < 0) terminalLeft = -lineLeft;
    if (lineTop + terminalTop < 0) terminalTop = -lineTop;
    terminal.style.cssText = `
      position: absolute;
      left: ${terminalLeft}px;
      top: ${terminalTop}px;
      width: ${SORT_INDICATOR_TERMINAL}px;
      height: ${SORT_INDICATOR_TERMINAL}px;
      border-radius: 50%;
      background: ${SORT_INDICATOR_COLOR};
      pointer-events: none;
    `;
    if (!terminal.parentElement) indicator.append(terminal);

    anchor.parentNode?.append(indicator);
  }

  private destroySortIndicator(): void {
    this.sortIndicatorEl?.remove();
    this.sortIndicatorEl = undefined;
  }

  /**
   * 流式布局把目标节点复制一份进行拖拽，在拖拽结束前不影响页面原布局样式
   */
  private generateGhostEl(el: HTMLElement): HTMLElement {
    if (this.ghostEl) {
      this.destroyGhostEl();
    }

    this.ghostEl = this.appendGhostEl(el);
    return this.ghostEl;
  }

  private appendGhostEl(el: HTMLElement): HTMLElement {
    const ghostEl = document.createElement('div') as HTMLElement;
    const { top, left } = getAbsolutePosition(el, getOffset(el));

    setIdToEl()(ghostEl, `${GHOST_EL_ID_PREFIX}${getIdFromEl()(el)}`);

    ghostEl.style.cssText = `
      z-index: ${ZIndex.GHOST_EL};
      opacity: .6;
      position: absolute;
      left: ${left}px;
      top: ${top}px;
      margin: 0;
      background: blue;
      width: ${el.clientWidth}px;
      height: ${el.clientHeight}px;
    `;
    el.after(ghostEl);

    return ghostEl;
  }
}
