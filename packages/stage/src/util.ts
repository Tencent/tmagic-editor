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
import { getIdFromEl, removeClassName } from '@tmagic/core';

import { GHOST_EL_ID_PREFIX, Mode, SELECTED_CLASS, SORT_INDICATOR_EL_ID_PREFIX, ZIndex } from './const';
import type { Offset, SortEventData, TargetElement } from './types';

/** 流式排序时不参与兄弟节点计算的占位节点（拖拽镜像、插入指示线） */
const isSortPlaceholder = (el: HTMLElement): boolean => {
  const id = getIdFromEl()(el);
  return !!id && (id.startsWith(GHOST_EL_ID_PREFIX) || id.startsWith(SORT_INDICATOR_EL_ID_PREFIX));
};

const getFlowBrothers = (target: TargetElement): HTMLElement[] =>
  Array.from(target.parentNode?.children || []).filter(
    (child) => !isSortPlaceholder(child as HTMLElement),
  ) as HTMLElement[];

export type SortEdge = 'top' | 'bottom' | 'left' | 'right';

export interface SortInsertion extends SortEventData {
  /** 插入线贴在锚点的哪一条边；没有可落点的节点时为 null */
  edge: SortEdge | null;
  /** 插入线所依附的兄弟节点 */
  anchor: HTMLElement | null;
}

export type FlowAxis = 'vertical' | 'horizontal' | 'both';

/**
 * 流式拖动的比较方向。
 * inline / inline-block 以及会换行的 flex（含纵向换行）可以上下也可以左右；
 * 不换行的横向 flex 只看左右，其余只看上下。
 */
export const getFlowAxis = (target: Element | null | undefined): FlowAxis => {
  if (!target) return 'vertical';
  const parent = target.parentElement;
  if (parent) {
    const { display, flexDirection, flexWrap } = getComputedStyle(parent);
    if (display === 'flex' || display === 'inline-flex') {
      const wraps = flexWrap === 'wrap' || flexWrap === 'wrap-reverse';
      if (wraps) return 'both';
      const horizontal = flexDirection === 'row' || flexDirection === 'row-reverse';
      return horizontal ? 'horizontal' : 'vertical';
    }
  }
  const { display } = getComputedStyle(target);
  if (display === 'inline' || display === 'inline-block') return 'both';
  return 'vertical';
};

/** 横向 flex，或组件自身是 inline / inline-block 时，流式拖动包含左右方向 */
export const isHorizontalFlow = (target: Element | null | undefined): boolean => {
  const axis = getFlowAxis(target);
  return axis === 'horizontal' || axis === 'both';
};

const getParents = (el: Element, relative: Element) => {
  let cur: Element | null = el.parentElement;
  const parents: Element[] = [];
  while (cur && cur !== relative) {
    parents.push(cur);
    cur = cur.parentElement;
  }
  return parents;
};

export const getOffset = (el: Element): Offset => {
  const htmlEl = el as HTMLElement;
  const { offsetParent } = htmlEl;

  const left = htmlEl.offsetLeft || 0;
  const top = htmlEl.offsetTop || 0;

  // 在 Webkit 中，如果元素为隐藏的（该元素或其祖先元素的 style.display 为 "none"），或者该元素的 style.position 被设为 "fixed"，则该属性返回 null。
  // 在 IE 9 中，如果该元素的 style.position 被设置为 "fixed"，则该属性返回 null。（display:none 无影响。）
  // body offsetParent 为 null
  if (offsetParent) {
    const parentOffset = getOffset(offsetParent as HTMLElement);
    return {
      left: left + parentOffset.left,
      top: top + parentOffset.top,
    };
  }

  return {
    left,
    top,
  };
};

// 将蒙层占位节点覆盖在原节点上方
export const getTargetElStyle = (el: TargetElement, zIndex?: ZIndex) => {
  const offset = getOffset(el);
  const { transform, border } = getComputedStyle(el);
  return `
    position: absolute;
    transform: ${transform};
    left: ${offset.left}px;
    top: ${offset.top}px;
    width: ${el.clientWidth}px;
    height: ${el.clientHeight}px;
    border: ${border};
    opacity: 0;
    ${typeof zIndex !== 'undefined' ? `z-index: ${zIndex};` : ''}
  `;
};

export const getAbsolutePosition = (el: HTMLElement, { top, left }: Offset) => {
  const { offsetParent } = el;

  // 在 Webkit 中，如果元素为隐藏的（该元素或其祖先元素的 style.display 为 "none"），或者该元素的 style.position 被设为 "fixed"，则该属性返回 null。
  // 在 IE 9 中，如果该元素的 style.position 被设置为 "fixed"，则该属性返回 null。（display:none 无影响。）
  // body offsetParent 为 null
  if (offsetParent) {
    const parentOffset = getOffset(offsetParent as HTMLElement);
    return {
      left: left - parentOffset.left,
      top: top - parentOffset.top,
    };
  }

  return { left, top };
};

export const isAbsolute = (style: { position?: string }): boolean => style.position === 'absolute';

export const isRelative = (style: { position?: string }): boolean => style.position === 'relative';

export const isStatic = (style: { position?: string }): boolean => style.position === 'static';

export const isFixed = (style: { position?: string }): boolean => style.position === 'fixed';

export const isFixedParent = (el: Element) => {
  let fixed = false;
  let dom = el;
  while (dom) {
    fixed = isFixed(getComputedStyle(dom));
    if (fixed) {
      break;
    }
    const { parentElement } = dom;
    if (!parentElement || parentElement.tagName === 'BODY') {
      break;
    }
    dom = parentElement;
  }
  return fixed;
};

export const getMode = (el: Element): Mode => {
  if (isFixedParent(el)) return Mode.FIXED;
  const style = getComputedStyle(el);
  if (isStatic(style) || isRelative(style)) return Mode.SORTABLE;
  return Mode.ABSOLUTE;
};

export const getScrollParent = (element: HTMLElement, includeHidden = false): HTMLElement | null => {
  let style = getComputedStyle(element);
  const overflowRegex = includeHidden ? /(auto|scroll|hidden)/ : /(auto|scroll)/;

  if (isFixed(style)) return null;

  for (let parent = element; parent.parentElement;) {
    parent = parent.parentElement;

    if (parent.tagName === 'HTML') return parent;

    style = getComputedStyle(parent);

    if (isAbsolute(style) && isStatic(style)) continue;

    if (overflowRegex.test(style.overflow + style.overflowY + style.overflowX)) return parent;
  }

  return null;
};

/**
 * 判断文档是否可见
 * @description 浏览器 tab 切到后台、窗口最小化时文档 visibilityState 为 hidden；
 * 只将 hidden 视为不可见，避免 prerender 等中间态被误判
 * @param doc 目标文档
 */
export const isDocumentVisible = (doc: Document | null | undefined): boolean => doc?.visibilityState !== 'hidden';

/**
 * 判断元素是否可见
 * @description 元素未挂载到文档、或其自身/祖先被 display:none、visibility:hidden 隐藏时视为不可见；
 * 优先使用浏览器提供的 checkVisibility，不支持时退化为沿祖先链检查计算样式
 * @param el 目标元素
 */
export const isElementVisible = (el: Element | null | undefined): boolean => {
  if (!el?.isConnected) return false;

  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({ checkVisibilityCSS: true });
  }

  for (let node: Element | null = el; node; node = node.parentElement) {
    const { display, visibility } = getComputedStyle(node);
    if (display === 'none' || visibility === 'hidden') return false;
  }

  return true;
};

/**
 * 将元素滚动到指定滚动容器的可视区域内（仅垂直方向，滚动最小距离）
 * @description 与原生 scrollIntoView 不同，只滚动指定的容器自身，不会连带滚动外层祖先滚动容器，
 * 避免编辑器画布外层容器（如 stage 外层使用 transform 模拟滚动的容器）被浏览器自动滚动导致整个画布位移
 * @param el 目标元素
 * @param container 滚动容器
 */
export const scrollElementIntoView = (el: Element, container: HTMLElement): void => {
  const { ownerDocument } = container;
  const win = ownerDocument?.defaultView;
  if (!ownerDocument || !win) return;

  const elRect = el.getBoundingClientRect();

  let viewTop = 0;
  let viewHeight = 0;

  if (container === ownerDocument.documentElement || container === ownerDocument.body) {
    // 文档滚动元素的可视区域为窗口视口
    viewTop = 0;
    viewHeight = win.innerHeight;
  } else {
    const containerRect = container.getBoundingClientRect();
    viewTop = containerRect.top + container.clientTop;
    viewHeight = container.clientHeight;
  }

  const viewBottom = viewTop + viewHeight;

  let delta = 0;
  if (elRect.top < viewTop) {
    delta = elRect.top - viewTop;
  } else if (elRect.bottom > viewBottom) {
    // 元素高度超过可视区域高度时，优先保证元素顶部可见
    delta = Math.min(elRect.bottom - viewBottom, elRect.top - viewTop);
  }

  if (delta !== 0) {
    container.scrollTop += delta;
  }
};

export const removeSelectedClassName = (doc: Document) => {
  const oldEl = doc.querySelector(`.${SELECTED_CLASS}`);

  if (oldEl) {
    removeClassName(oldEl, SELECTED_CLASS);
    if (oldEl.parentNode) removeClassName(oldEl.parentNode as Element, `${SELECTED_CLASS}-parent`);
    doc.querySelectorAll(`.${SELECTED_CLASS}-parents`).forEach((item) => {
      removeClassName(item, `${SELECTED_CLASS}-parents`);
    });
  }
};

export const addSelectedClassName = (el: Element, doc: Document) => {
  el.classList.add(SELECTED_CLASS);
  (el.parentNode as Element)?.classList.add(`${SELECTED_CLASS}-parent`);
  getParents(el, doc.body).forEach((item) => {
    item.classList.add(`${SELECTED_CLASS}-parents`);
  });
};

/**
 * 下移组件位置
 * @param {number} deltaTop 偏移量
 * @param {Object} detail 当前选中的组件配置
 */
export const down = (deltaTop: number, target: TargetElement): SortEventData => {
  let swapIndex = 0;
  let addUpH = target.clientHeight;
  const brothers = getFlowBrothers(target);
  const index = brothers.indexOf(target as HTMLElement);
  // 往下移动
  const downEls = brothers.slice(index + 1) as HTMLElement[];

  for (let i = 0; i < downEls.length; i++) {
    const ele = downEls[i];
    // 是 fixed 不做处理
    if (ele.style?.position === 'fixed') {
      continue;
    }
    addUpH += ele.clientHeight / 2;
    if (deltaTop <= addUpH) {
      break;
    }
    addUpH += ele.clientHeight / 2;
    swapIndex = i;
  }

  const src = getIdFromEl()(target) || '';

  return {
    src,
    dist: downEls.length && swapIndex > -1 ? getIdFromEl()(downEls[swapIndex]) || '' : src,
  };
};

/**
 * 上移组件位置
 * @param {Array} brothers 处于同一容器下的所有子组件配置
 * @param {number} index 当前组件所处的位置
 * @param {number} deltaTop 偏移量
 * @param {Object} detail 当前选中的组件配置
 */
export const up = (deltaTop: number, target: TargetElement): SortEventData => {
  const brothers = getFlowBrothers(target);
  const index = brothers.indexOf(target as HTMLElement);
  // 往上移动
  const upEls = brothers.slice(0, index) as HTMLElement[];

  let addUpH = target.clientHeight;
  let swapIndex = upEls.length - 1;

  for (let i = upEls.length - 1; i >= 0; i--) {
    const ele = upEls[i];
    if (!ele) continue;
    // 是 fixed 不做处理
    if (ele.style.position === 'fixed') continue;

    addUpH += ele.clientHeight / 2;
    if (-deltaTop <= addUpH) break;
    addUpH += ele.clientHeight / 2;

    swapIndex = i;
  }

  const src = getIdFromEl()(target) || '';

  return {
    src,
    dist: upEls.length && swapIndex > -1 ? getIdFromEl()(upEls[swapIndex]) || '' : src,
  };
};

const flowSortItems = (target: TargetElement): HTMLElement[] =>
  getFlowBrothers(target).filter((el) => el.style?.position !== 'fixed');

const axisDistance = (probe: number, start: number, end: number): number => {
  if (probe < start) return start - probe;
  if (probe > end) return probe - end;
  return 0;
};

const distanceToRect = (rect: DOMRect, probeX: number, probeY: number): number =>
  axisDistance(probeX, rect.left, rect.right) + axisDistance(probeY, rect.top, rect.bottom);

interface FlowBand {
  items: HTMLElement[];
  start: number;
  end: number;
}

/** 行按 top 聚成带，列按 left 聚成带。同一条带里起点差不超过半条带宽 */
const groupBands = (items: HTMLElement[], column: boolean): FlowBand[] => {
  const bands: FlowBand[] = [];
  for (const el of items) {
    const rect = el.getBoundingClientRect();
    const start = column ? rect.left : rect.top;
    const end = column ? rect.right : rect.bottom;
    const size = Math.max(end - start, 1);
    const band = bands.find((candidate) => {
      const bandSize = Math.max(candidate.end - candidate.start, size) / 2;
      return Math.abs(candidate.start - start) <= bandSize;
    });
    if (band) {
      band.items.push(el);
      band.start = Math.min(band.start, start);
      band.end = Math.max(band.end, end);
    } else {
      bands.push({ items: [el], start, end });
    }
  }
  bands.sort((a, b) => a.start - b.start);
  return bands;
};

const bandMid = (el: HTMLElement, column: boolean): number => {
  const box = el.getBoundingClientRect();
  return column ? box.top + (box.bottom - box.top) / 2 : box.left + (box.right - box.left) / 2;
};

const closestOnBand = (items: HTMLElement[], probe: number, column: boolean): HTMLElement =>
  items.reduce((best, el) =>
    Math.abs(bandMid(el, column) - probe) < Math.abs(bandMid(best, column) - probe) ? el : best,
  );

/** 还在当前行或列里时只沿主轴插入，避免另一半被当成换行或换列 */
const besideInBand = (anchor: HTMLElement, probe: number, column: boolean, reversed: boolean) => {
  const rect = anchor.getBoundingClientRect();
  const start = column ? rect.top : rect.left;
  const size = column ? rect.bottom - rect.top : rect.right - rect.left;
  const onEnd = probe > start + size / 2;
  let edge: SortEdge;
  if (column) edge = onEnd ? 'bottom' : 'top';
  else edge = onEnd ? 'right' : 'left';
  const insertAfter = onEnd ? !reversed : reversed;
  return { anchor, edge, distAnchor: anchor, insertAfter };
};

/**
 * 换到相邻行或列时，落到目标节点的视觉位置。
 * 正向主轴插到目标前面；反向主轴且源还在目标前面时，sort 才会把源放到目标原来的下标。
 */
const crossInsertAfter = (
  items: HTMLElement[],
  target: TargetElement,
  anchor: HTMLElement,
  reversed: boolean,
): boolean => {
  if (!reversed) return false;
  const srcIndex = items.indexOf(target as HTMLElement);
  const anchorIndex = items.indexOf(anchor);
  return srcIndex >= 0 && srcIndex < anchorIndex;
};

const crossEdge = (column: boolean, after: boolean): SortEdge => {
  if (column) return after ? 'right' : 'left';
  return after ? 'bottom' : 'top';
};

/**
 * 预览还压在当前行或列上时沿主轴画线。
 * 离开后画在交叉轴上：中间间隙落到相邻行或列，超出首尾则插到整段前面或后面。
 */
const hitWrapped = (
  items: HTMLElement[],
  probeX: number,
  probeY: number,
  column: boolean,
  reversed: boolean,
  target: TargetElement,
) => {
  const bands = groupBands(items, column);
  if (!bands.length) return null;

  const probeCross = column ? probeX : probeY;
  const probeMain = column ? probeY : probeX;

  let bandIndex = bands.findIndex((band) => probeCross >= band.start && probeCross <= band.end);
  let outside: 'before' | 'after' | null = null;
  if (bandIndex < 0) {
    let bestDist = Number.POSITIVE_INFINITY;
    bands.forEach((band, index) => {
      const dist = probeCross < band.start ? band.start - probeCross : probeCross - band.end;
      if (dist < bestDist) {
        bestDist = dist;
        bandIndex = index;
        outside = probeCross < band.start ? 'before' : 'after';
      }
    });
  }

  const band = bands[bandIndex];
  const anchor = closestOnBand(band.items, probeMain, column);
  if (outside === 'after' && bandIndex < bands.length - 1) {
    const distAnchor = closestOnBand(bands[bandIndex + 1].items, probeMain, column);
    return {
      anchor,
      edge: crossEdge(column, true),
      distAnchor,
      insertAfter: crossInsertAfter(items, target, distAnchor, reversed),
    };
  }
  if (outside === 'before' && bandIndex > 0) {
    const distAnchor = closestOnBand(bands[bandIndex - 1].items, probeMain, column);
    return {
      anchor,
      edge: crossEdge(column, false),
      distAnchor,
      insertAfter: crossInsertAfter(items, target, distAnchor, reversed),
    };
  }
  if (outside === 'after') {
    const endItem = band.items[band.items.length - 1];
    return { anchor: endItem, edge: crossEdge(column, true), distAnchor: endItem, insertAfter: true };
  }
  if (outside === 'before') {
    const startItem = band.items[0];
    return { anchor: startItem, edge: crossEdge(column, false), distAnchor: startItem, insertAfter: false };
  }
  return besideInBand(anchor, probeMain, column, reversed);
};

/**
 * 预览中心落在兄弟节点的哪一条边。
 * 不在任何节点内时贴到距离最近的节点。
 */
const hitSortAnchor = (
  items: HTMLElement[],
  probeX: number,
  probeY: number,
  axis: 'vertical' | 'horizontal',
): { anchor: HTMLElement; edge: SortEdge } | null => {
  if (!items.length) return null;

  let anchor = items.find((el) => distanceToRect(el.getBoundingClientRect(), probeX, probeY) === 0);
  if (!anchor) {
    anchor = items.reduce((best, el) => {
      const bestDist = distanceToRect(best.getBoundingClientRect(), probeX, probeY);
      const dist = distanceToRect(el.getBoundingClientRect(), probeX, probeY);
      return dist < bestDist ? el : best;
    });
  }

  const rect = anchor.getBoundingClientRect();
  const vertical = axis === 'vertical';
  const start = vertical ? rect.top : rect.left;
  const size = vertical ? rect.bottom - rect.top : rect.right - rect.left;
  const probe = vertical ? probeY : probeX;
  const after = probe > start + size / 2;
  let edge: SortEdge;
  if (vertical) {
    edge = after ? 'bottom' : 'top';
  } else {
    edge = after ? 'right' : 'left';
  }
  return { anchor, edge };
};

/**
 * 把「插到锚点前/后」换成 sort(src, dist) 能表达的目标 id。
 * 源在目标前面时，sort 会把源插到目标之后；源在目标后面时，sort 会把源插到目标之前。
 * 锚点就是被拖节点时，四条边都还是当前占位。
 */
const distForInsertion = (
  items: HTMLElement[],
  target: TargetElement,
  anchor: HTMLElement,
  insertAfter: boolean,
): string => {
  const src = getIdFromEl()(target) || '';
  const srcIndex = items.indexOf(target as HTMLElement);
  const anchorIndex = items.indexOf(anchor);
  if (srcIndex < 0 || anchorIndex < 0 || srcIndex === anchorIndex) return src;

  if (insertAfter) {
    if (srcIndex < anchorIndex) return getIdFromEl()(anchor) || src;
    const next = items[anchorIndex + 1];
    if (!next || next === target) return src;
    return getIdFromEl()(next) || src;
  }

  if (srcIndex > anchorIndex) return getIdFromEl()(anchor) || src;
  const prev = items[anchorIndex - 1];
  if (!prev || prev === target) return src;
  return getIdFromEl()(prev) || src;
};

/**
 * 多选拖动的探针落在组的哪一头。
 * 往文档顺序的前面拖，跟第一个选中项；往后面拖，跟最后一个。组内顺序与抓住哪一个无关。
 */
export const pickFlowEdge = (items: HTMLElement[], translateX: number, translateY: number): HTMLElement | undefined => {
  if (!items.length) return undefined;
  const first = items[0];
  const last = items[items.length - 1];
  if (first === last) return first;

  const axis = getFlowAxis(first);
  const { column, reversed } = readFlexFlow(first.parentElement);
  const vertical = axis === 'vertical' || column;
  const mainDelta = vertical ? translateY : translateX;
  const crossDelta = vertical ? translateX : translateY;
  let delta = mainDelta;
  let axisReversed = reversed;
  if (axis === 'both' && Math.abs(crossDelta) > Math.abs(mainDelta)) {
    delta = crossDelta;
    axisReversed = false;
  }
  if (!delta) return first;
  return (axisReversed ? delta < 0 : delta > 0) ? last : first;
};

const readFlexFlow = (container: Element | null | undefined): { column: boolean; reversed: boolean } => {
  if (!container) return { column: false, reversed: false };
  const { display, flexDirection } = getComputedStyle(container);
  if (display !== 'flex' && display !== 'inline-flex') return { column: false, reversed: false };
  if (flexDirection === 'column' || flexDirection === 'column-reverse') {
    return { column: true, reversed: flexDirection === 'column-reverse' };
  }
  return { column: false, reversed: flexDirection === 'row-reverse' };
};

interface FlowHit {
  anchor: HTMLElement;
  edge: SortEdge;
  distAnchor: HTMLElement;
  /** 在文档顺序上插到 distAnchor 后面；false 表示插到它前面 */
  insertAfter: boolean;
}

const resolveFlowHit = (
  items: HTMLElement[],
  target: TargetElement,
  probeX: number,
  probeY: number,
): FlowHit | null => {
  const axis = getFlowAxis(target);
  const { column, reversed } = readFlexFlow(target.parentElement);
  if (axis === 'both') {
    return hitWrapped(items, probeX, probeY, column, reversed, target);
  }

  const hit = hitSortAnchor(items, probeX, probeY, axis);
  if (!hit) return null;

  const vertical = axis === 'vertical';
  let forward: SortEdge;
  if (vertical) forward = column && reversed ? 'top' : 'bottom';
  else forward = reversed ? 'left' : 'right';
  return {
    anchor: hit.anchor,
    edge: hit.edge,
    distAnchor: hit.anchor,
    insertAfter: hit.edge === forward,
  };
};

/**
 * 按拖拽预览的中心决定插入线和排序目标。
 * 会换行时，沿主轴的线表示仍插在这一行或这一列里；交叉轴上的线表示已经换到相邻行或列。
 * 预览中心还在被拖节点自己身上时不改变顺序。
 * 预览与组件在同一文档里，避免画布 iframe 和指针不在一个坐标系。
 */
export const resolveSortInsertion = (ghostEl: HTMLElement, target: TargetElement): SortInsertion => {
  const src = getIdFromEl()(target) || '';
  const items = flowSortItems(target);
  const ghostRect = ghostEl.getBoundingClientRect();
  const probeX = ghostRect.left + ghostRect.width / 2;
  const probeY = ghostRect.top + ghostRect.height / 2;
  const hit = resolveFlowHit(items, target, probeX, probeY);
  if (!hit) return { src, dist: src, edge: null, anchor: null };
  return {
    src,
    dist: distForInsertion(items, target, hit.distAnchor, hit.insertAfter),
    edge: hit.edge,
    anchor: hit.anchor,
  };
};

export interface GroupSortInsertion {
  /** 参与排序的节点，按文档顺序 */
  srcIds: string[];
  /** 整组插到移动前兄弟列表的这个下标之前。含 fixed 兄弟，不含排序占位节点 */
  index: number;
  edge: SortEdge | null;
  anchor: HTMLElement | null;
  /** 插入后兄弟顺序是否变化 */
  moved: boolean;
}

/** 先拿走选中节点，再按原列表下标把它们作为一组插回去，组内仍是原来的文档顺序 */
const placeGroup = (items: HTMLElement[], selected: HTMLElement[], index: number): HTMLElement[] => {
  const selectedSet = new Set(selected);
  const ordered = items.filter((el) => selectedSet.has(el));
  const insertAt = items.slice(0, Math.max(0, index)).filter((el) => !selectedSet.has(el)).length;
  const next = items.filter((el) => !selectedSet.has(el));
  next.splice(insertAt, 0, ...ordered);
  return next;
};

/**
 * 多选流式拖动的插入位置。
 * 探针是选中组沿拖动方向的那一头：往前是第一个，往后是最后一个。
 * 选中节点按文档顺序整组落到这个位置。
 */
export const resolveGroupSortInsertion = (
  ghostEl: HTMLElement,
  targets: HTMLElement[],
  dragged: HTMLElement = targets[0],
): GroupSortInsertion => {
  const primary = targets.find((el) => el.parentElement) ?? targets[0];
  const empty: GroupSortInsertion = { srcIds: [], index: 0, edge: null, anchor: null, moved: false };
  if (!primary) return empty;

  // 命中只看流式兄弟。下标要含 fixed，才能和 DSL items 对齐
  const flowItems = flowSortItems(primary);
  const items = getFlowBrothers(primary).filter((el) => Boolean(getIdFromEl()(el)));
  const selected = items.filter((el) => targets.includes(el));
  const srcIds = selected.map((el) => getIdFromEl()(el) || '').filter(Boolean);
  if (!selected.length) return { ...empty, srcIds };

  const probeTarget = selected.includes(dragged) ? dragged : selected[0];
  const ghostRect = ghostEl.getBoundingClientRect();
  const hit = resolveFlowHit(
    flowItems,
    probeTarget,
    ghostRect.left + ghostRect.width / 2,
    ghostRect.top + ghostRect.height / 2,
  );
  if (!hit) {
    return { srcIds, index: items.indexOf(selected[0]), edge: null, anchor: null, moved: false };
  }

  let index = items.indexOf(hit.distAnchor);
  if (index < 0) index = items.indexOf(selected[0]);
  else if (hit.insertAfter) index += 1;

  const next = placeGroup(items, selected, index);
  const moved = next.length !== items.length || next.some((el, itemIndex) => el !== items[itemIndex]);
  return { srcIds, index, edge: hit.edge, anchor: hit.anchor, moved };
};

export const isMoveableButton = (target: Element) =>
  target.classList.contains('moveable-button') || target.parentElement?.classList.contains('moveable-button');

export const getMarginValue = (el: Element) => {
  if (!el)
    return {
      marginLeft: 0,
      marginTop: 0,
    };

  const { marginLeft, marginTop } = getComputedStyle(el);

  const marginLeftValue = parseFloat(marginLeft) || 0;
  const marginTopValue = parseFloat(marginTop) || 0;

  return {
    marginLeft: marginLeftValue,
    marginTop: marginTopValue,
  };
};

export const getBorderWidth = (el: Element) => {
  if (!el)
    return {
      borderLeftWidth: 0,
      borderRightWidth: 0,
      borderTopWidth: 0,
      borderBottomWidth: 0,
    };

  const { borderLeftWidth, borderRightWidth, borderTopWidth, borderBottomWidth } = getComputedStyle(el);

  return {
    borderLeftWidth: parseFloat(borderLeftWidth) || 0,
    borderRightWidth: parseFloat(borderRightWidth) || 0,
    borderTopWidth: parseFloat(borderTopWidth) || 0,
    borderBottomWidth: parseFloat(borderBottomWidth) || 0,
  };
};
