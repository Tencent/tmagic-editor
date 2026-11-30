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
import { beforeEach, describe, expect, test, vi } from 'vitest';

import * as util from '../../src/util';

Object.defineProperties(globalThis.HTMLElement.prototype, {
  offsetWidth: {
    get() {
      return parseFloat(this.style.width) || 0;
    },
  },
  offsetHeight: {
    get() {
      return parseFloat(this.style.height) || 0;
    },
  },
  offsetTop: {
    get() {
      if (this.style.position === 'absolute') {
        return parseFloat(this.style.top) || 0;
      }
      return 0;
    },
  },
  offsetLeft: {
    get() {
      if (this.style.position === 'absolute') {
        return parseFloat(this.style.left) || 0;
      }
      return 0;
    },
  },
  offsetParent: {
    get() {
      let parent = this.parentNode;
      while (parent) {
        if (parent.style?.position === 'absolute') {
          return parent;
        }
        parent = parent.parentNode;
      }
    },
  },
});

const createElement = () => {
  const el = globalThis.document.createElement('div');
  el.style.cssText = 'width: 100px; height: 100px; position: absolute; left: 100px; top: 100px;';
  return el;
};

describe('getOffset', () => {
  const root = globalThis.document.createElement('div');
  const div = globalThis.document.createElement('div');

  beforeEach(() => {
    globalThis.document.body.innerHTML = '';
    globalThis.document.body.appendChild(root);
  });

  test('没有offsetParent， 没有left、top', () => {
    div.style.cssText = 'width: 100px; height: 100px';
    root.appendChild(div);
    const offset = util.getOffset(div);
    expect(offset.left).toBe(0);
    expect(offset.top).toBe(0);
  });

  test('没有offsetParent， 有left、top', () => {
    const el = createElement();
    root.appendChild(el);
    const offset = util.getOffset(el);
    expect(offset.left).toBe(100);
    expect(offset.top).toBe(100);
  });

  test('有offsetParent， 没有left、top', () => {
    const parent = createElement();
    div.style.cssText = 'width: 100px; height: 100px';
    parent.appendChild(div);
    root.appendChild(parent);

    const offset = util.getOffset(div);
    expect(offset.left).toBe(100);
    expect(offset.top).toBe(100);
  });
});

describe('getAbsolutePosition', () => {
  const root = globalThis.document.createElement('div');
  const div = globalThis.document.createElement('div');

  beforeEach(() => {
    globalThis.document.body.innerHTML = '';
    globalThis.document.body.appendChild(root);
  });

  test('有offsetParent', () => {
    const parent = createElement();
    div.style.cssText = 'width: 100px; height: 100px';
    parent.appendChild(div);
    root.appendChild(parent);
    const offset = util.getAbsolutePosition(div, { left: 100, top: 100 });
    expect(offset.left).toBe(0);
    expect(offset.top).toBe(0);
  });

  test('没有offsetParent', () => {
    const el = createElement();
    root.appendChild(el);
    const offset = util.getAbsolutePosition(el, { left: 100, top: 100 });
    expect(offset.left).toBe(100);
    expect(offset.top).toBe(100);
  });
});

describe('isFixed', () => {
  test('true', () => {
    expect(
      util.isFixed({
        position: 'fixed',
      }),
    ).toBeTruthy();
  });

  test('false', () => {
    expect(
      util.isFixed({
        position: 'absolute',
      }),
    ).toBeFalsy();

    expect(util.isFixed({})).toBeFalsy();
  });
});

describe('isAbsolute / isRelative / isStatic', () => {
  test('isAbsolute', () => {
    expect(util.isAbsolute({ position: 'absolute' })).toBe(true);
    expect(util.isAbsolute({ position: 'fixed' })).toBe(false);
  });
  test('isRelative', () => {
    expect(util.isRelative({ position: 'relative' })).toBe(true);
    expect(util.isRelative({})).toBe(false);
  });
  test('isStatic', () => {
    expect(util.isStatic({ position: 'static' })).toBe(true);
    expect(util.isStatic({ position: 'absolute' })).toBe(false);
  });
});

describe('getMarginValue / getBorderWidth', () => {
  test('getMarginValue 空元素返回 0', () => {
    expect(util.getMarginValue(null as any)).toEqual({ marginLeft: 0, marginTop: 0 });
  });

  test('getMarginValue 元素返回 px 数字', () => {
    const el = globalThis.document.createElement('div');
    el.style.marginLeft = '5px';
    el.style.marginTop = '10px';
    globalThis.document.body.appendChild(el);
    const result = util.getMarginValue(el);
    expect(typeof result.marginLeft).toBe('number');
    expect(typeof result.marginTop).toBe('number');
  });

  test('getBorderWidth 空元素返回 0', () => {
    expect(util.getBorderWidth(null as any)).toEqual({
      borderLeftWidth: 0,
      borderRightWidth: 0,
      borderTopWidth: 0,
      borderBottomWidth: 0,
    });
  });

  test('getBorderWidth 真实元素', () => {
    const el = globalThis.document.createElement('div');
    el.style.borderLeftWidth = '1px';
    el.style.borderRightWidth = '2px';
    el.style.borderTopWidth = '3px';
    el.style.borderBottomWidth = '4px';
    globalThis.document.body.appendChild(el);
    const result = util.getBorderWidth(el);
    expect(typeof result.borderLeftWidth).toBe('number');
  });
});

describe('isMoveableButton', () => {
  test('元素自身有 moveable-button class', () => {
    const el = globalThis.document.createElement('div');
    el.classList.add('moveable-button');
    expect(util.isMoveableButton(el)).toBe(true);
  });
  test('父元素有 moveable-button class', () => {
    const parent = globalThis.document.createElement('div');
    parent.classList.add('moveable-button');
    const child = globalThis.document.createElement('span');
    parent.appendChild(child);
    expect(util.isMoveableButton(child)).toBe(true);
  });
  test('既不在自身也不在父元素上', () => {
    const el = globalThis.document.createElement('div');
    expect(util.isMoveableButton(el)).toBeFalsy();
  });
});

describe('addSelectedClassName / removeSelectedClassName', () => {
  test('add 与 remove 选中类名工作', () => {
    const root = globalThis.document.createElement('div');
    const child = globalThis.document.createElement('div');
    root.appendChild(child);
    globalThis.document.body.innerHTML = '';
    globalThis.document.body.appendChild(root);

    util.addSelectedClassName(child, globalThis.document);
    expect(child.classList.contains('tmagic-stage-selected-area')).toBe(true);

    util.removeSelectedClassName(globalThis.document);
    expect(child.classList.contains('tmagic-stage-selected-area')).toBe(false);
  });
});

describe('getMode', () => {
  test('fixed 父元素返回 FIXED', () => {
    const fixed = globalThis.document.createElement('div');
    fixed.style.position = 'fixed';
    const child = globalThis.document.createElement('div');
    fixed.appendChild(child);
    globalThis.document.body.innerHTML = '';
    globalThis.document.body.appendChild(fixed);
    const mode = util.getMode(child);
    expect(mode).toBeDefined();
  });

  test('relative/static 返回 SORTABLE 默认', () => {
    const el = globalThis.document.createElement('div');
    el.style.position = 'relative';
    globalThis.document.body.innerHTML = '';
    globalThis.document.body.appendChild(el);
    const mode = util.getMode(el);
    expect(mode).toBeDefined();
  });
});

describe('isFixedParent', () => {
  test('元素本身或祖先含 fixed', () => {
    const root = globalThis.document.createElement('div');
    root.style.position = 'fixed';
    const child = globalThis.document.createElement('div');
    root.appendChild(child);
    globalThis.document.body.innerHTML = '';
    globalThis.document.body.appendChild(root);
    expect(util.isFixedParent(child)).toBe(true);
  });

  test('没有 fixed 祖先返回 false', () => {
    const el = globalThis.document.createElement('div');
    globalThis.document.body.innerHTML = '';
    globalThis.document.body.appendChild(el);
    expect(util.isFixedParent(el)).toBe(false);
  });
});

describe('getTargetElStyle', () => {
  test('返回包含 transform/border/width/height 的样式', () => {
    const el = globalThis.document.createElement('div');
    el.style.cssText = 'width: 100px; height: 50px;';
    globalThis.document.body.appendChild(el);
    const style = util.getTargetElStyle(el as any, 1 as any);
    expect(style).toContain('width');
    expect(style).toContain('height');
    expect(style).toContain('z-index: 1');
  });
});

describe('down / up 排序', () => {
  const setupSiblings = () => {
    const parent = globalThis.document.createElement('div');
    const a = globalThis.document.createElement('div');
    a.style.cssText = 'width:100px; height:50px';
    a.dataset.tmagicId = 'a';
    const b = globalThis.document.createElement('div');
    b.style.cssText = 'width:100px; height:50px';
    b.dataset.tmagicId = 'b';
    const c = globalThis.document.createElement('div');
    c.style.cssText = 'width:100px; height:50px';
    c.dataset.tmagicId = 'c';
    parent.appendChild(a);
    parent.appendChild(b);
    parent.appendChild(c);
    return { parent, a, b, c };
  };

  test('down 返回 src/dist', () => {
    const { a } = setupSiblings();
    Object.defineProperty(a, 'clientHeight', { value: 50, configurable: true });
    const result = util.down(200, a);
    expect(result.src).toBe('a');
  });

  test('up 返回 src/dist', () => {
    const { c } = setupSiblings();
    Object.defineProperty(c, 'clientHeight', { value: 50, configurable: true });
    const result = util.up(-200, c);
    expect(result.src).toBe('c');
  });
});

describe('resolveSortInsertion', () => {
  const rect = (top: number, height: number): DOMRect => ({
    x: 0,
    y: top,
    width: 100,
    height,
    top,
    left: 0,
    right: 100,
    bottom: top + height,
    toJSON: () => ({}),
  });

  const setupColumn = () => {
    const parent = globalThis.document.createElement('div');
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.getBoundingClientRect = () => rect(index * 100, 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    parent.appendChild(ghost);
    return { parent, els, ghost };
  };

  test('预览中心在下一节点上半部分时，线在其上沿且不改变顺序', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(70, 100);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('top');
    expect(result).toMatchObject({ src: 'a', dist: 'a' });
  });

  test('预览中心越过下一节点中线时，插到该节点后面', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(110, 100);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('bottom');
    expect(result).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('向上拖到上一节点上半部分时，插到该节点前面', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(70, 100);
    const result = util.resolveSortInsertion(ghost, els[2]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('top');
    expect(result).toMatchObject({ src: 'c', dist: 'b' });
  });

  test('向上拖但仍在上一节点下半部分时，保持原位', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(110, 100);
    const result = util.resolveSortInsertion(ghost, els[2]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('bottom');
    expect(result).toMatchObject({ src: 'c', dist: 'c' });
  });

  test('预览低于所有节点时，线在最后一个节点下沿', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(360, 80);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[2]);
    expect(result.edge).toBe('bottom');
    expect(result).toMatchObject({ src: 'a', dist: 'c' });
  });

  test('源在锚点下方且要插到锚点后面时，落到锚点的下一个节点', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(20, 80);
    const result = util.resolveSortInsertion(ghost, els[2]);
    expect(result.anchor).toBe(els[0]);
    expect(result.edge).toBe('bottom');
    expect(result).toMatchObject({ src: 'c', dist: 'b' });
  });

  test('源在锚点上方且要插到锚点前面时，落到锚点的上一个节点', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(180, 80);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[2]);
    expect(result.edge).toBe('top');
    expect(result).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('插入指示线和 fixed 节点不参与命中', () => {
    const { parent, els, ghost } = setupColumn();
    const indicator = globalThis.document.createElement('div');
    indicator.dataset.tmagicId = 'sort_indicator_el_b';
    indicator.getBoundingClientRect = () => rect(100, 100);
    parent.insertBefore(indicator, els[1]);
    els[1].style.position = 'fixed';

    ghost.getBoundingClientRect = () => rect(110, 100);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[2]);
    expect(result.edge).toBe('top');
  });

  const horizontalRect = (left: number, width = 100): DOMRect => ({
    x: left,
    y: 0,
    width,
    height: 40,
    top: 0,
    left,
    right: left + width,
    bottom: 40,
    toJSON: () => ({}),
  });

  const setupRow = (direction: 'row' | 'row-reverse' = 'row') => {
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = direction;
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      const left = direction === 'row' ? index * 100 : (2 - index) * 100;
      el.getBoundingClientRect = () => horizontalRect(left);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);
    return { parent, els, ghost };
  };

  test('水平布局预览中心在下一节点左半部分时，线在其左沿且不改变顺序', () => {
    const { els, ghost } = setupRow();
    ghost.getBoundingClientRect = () => horizontalRect(70, 100);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('left');
    expect(result).toMatchObject({ src: 'a', dist: 'a' });
  });

  test('水平布局预览中心越过下一节点中线时，插到该节点右边', () => {
    const { els, ghost } = setupRow();
    ghost.getBoundingClientRect = () => horizontalRect(110, 100);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('right');
    expect(result).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('水平反向布局时，视觉右侧对应文档顺序的前面', () => {
    const { els, ghost } = setupRow('row-reverse');
    ghost.getBoundingClientRect = () => horizontalRect(110, 100);
    const result = util.resolveSortInsertion(ghost, els[2]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('right');
    expect(result).toMatchObject({ src: 'c', dist: 'b' });
  });

  test.each(['inline', 'inline-block'] as const)('%s 预览落在下一行组件上时，按这一行的左右插入', (display) => {
    const parent = globalThis.document.createElement('div');
    const place = (id: string, left: number, top: number) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.display = display;
      el.getBoundingClientRect = () => ({
        x: left,
        y: top,
        width: 100,
        height: 40,
        top,
        left,
        right: left + 100,
        bottom: top + 40,
        toJSON: () => ({}),
      });
      parent.appendChild(el);
      return el;
    };
    const a = place('a', 0, 0);
    place('b', 100, 0);
    const c = place('c', 0, 50);
    const ghost = globalThis.document.createElement('div');
    ghost.getBoundingClientRect = () => ({
      x: 10,
      y: 50,
      width: 80,
      height: 20,
      top: 50,
      left: 10,
      right: 90,
      bottom: 70,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, a);
    expect(result.anchor).toBe(c);
    expect(result.edge).toBe('left');
    expect(result).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('同一行下半区仍按左右插入，不画下方横线', () => {
    const parent = globalThis.document.createElement('div');
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.display = 'inline-block';
      el.getBoundingClientRect = () => horizontalRect(index * 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    ghost.getBoundingClientRect = () => ({
      x: 110,
      y: 20,
      width: 100,
      height: 20,
      top: 20,
      left: 110,
      right: 210,
      bottom: 40,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('right');
    expect(result).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('拖出当前行后横线表示换到下一行，而不是插到右边', () => {
    const parent = globalThis.document.createElement('div');
    const place = (id: string, left: number, top: number) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.display = 'inline-block';
      el.getBoundingClientRect = () => ({
        x: left,
        y: top,
        width: 100,
        height: 40,
        top,
        left,
        right: left + 100,
        bottom: top + 40,
        toJSON: () => ({}),
      });
      parent.appendChild(el);
      return el;
    };
    const a = place('a', 0, 0);
    const b = place('b', 100, 0);
    place('c', 200, 0);
    place('d', 0, 50);
    place('e', 100, 50);
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    ghost.getBoundingClientRect = () => ({
      x: 100,
      y: 35,
      width: 100,
      height: 20,
      top: 35,
      left: 100,
      right: 200,
      bottom: 55,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, a);
    expect(result.anchor).toBe(b);
    expect(result.edge).toBe('bottom');
    expect(result.dist).toBe('d');
  });

  test.each(['inline', 'inline-block'] as const)('%s 布局按左右插入', (display) => {
    const parent = globalThis.document.createElement('div');
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.display = display;
      el.getBoundingClientRect = () => horizontalRect(index * 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    ghost.getBoundingClientRect = () => horizontalRect(110, 100);
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('right');
    expect(result).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('纵向 flex 里的 inline-block 仍按上下插入', () => {
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = 'column';
    const els = ['a', 'b'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.display = 'inline-block';
      el.getBoundingClientRect = () => rect(index * 100, 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.getBoundingClientRect = () => rect(110, 100);
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.edge).toBe('bottom');
    expect(result).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('没有兄弟节点时不给出插入线', () => {
    const target = globalThis.document.createElement('div');
    target.dataset.tmagicId = 'solo';
    const ghost = globalThis.document.createElement('div');
    ghost.getBoundingClientRect = () => rect(0, 40);
    const result = util.resolveSortInsertion(ghost, target);
    expect(result).toMatchObject({ src: 'solo', dist: 'solo', edge: null, anchor: null });
  });

  test('预览中心还在自身下半部分时保持原位', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(20, 100);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[0]);
    expect(result.edge).toBe('bottom');
    expect(result).toMatchObject({ src: 'a', dist: 'a' });
  });

  test('预览中心还在自身上半部分时不和前一个交换', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(100, 40);
    const result = util.resolveSortInsertion(ghost, els[1]);
    expect(result.anchor).toBe(els[1]);
    expect(result.edge).toBe('top');
    expect(result).toMatchObject({ src: 'b', dist: 'b' });
  });

  test('水平布局预览中心还在自身右半部分时保持原位', () => {
    const { els, ghost } = setupRow();
    ghost.getBoundingClientRect = () => horizontalRect(20, 100);
    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[0]);
    expect(result.edge).toBe('right');
    expect(result).toMatchObject({ src: 'a', dist: 'a' });
  });

  test('拖到最后一行下方时，横线在行尾下沿并插到末尾', () => {
    const parent = globalThis.document.createElement('div');
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.display = 'inline-block';
      el.getBoundingClientRect = () => horizontalRect(index * 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    ghost.getBoundingClientRect = () => ({
      x: 100,
      y: 50,
      width: 40,
      height: 20,
      top: 50,
      left: 100,
      right: 140,
      bottom: 70,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, els[0]);
    expect(result.anchor).toBe(els[2]);
    expect(result.edge).toBe('bottom');
    expect(result).toMatchObject({ src: 'a', dist: 'c' });
  });

  test('拖到第一行上方时，横线在行首上沿并插到开头', () => {
    const parent = globalThis.document.createElement('div');
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.display = 'inline-block';
      el.getBoundingClientRect = () => horizontalRect(index * 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_c';
    ghost.getBoundingClientRect = () => ({
      x: 100,
      y: -30,
      width: 40,
      height: 20,
      top: -30,
      left: 100,
      right: 140,
      bottom: -10,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, els[2]);
    expect(result.anchor).toBe(els[0]);
    expect(result.edge).toBe('top');
    expect(result).toMatchObject({ src: 'c', dist: 'a' });
  });

  test('横向反向换行时，向下换行落到下一行同一视觉格', () => {
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = 'row-reverse';
    parent.style.flexWrap = 'wrap';
    const place = (id: string, left: number, top: number) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.getBoundingClientRect = () => ({
        x: left,
        y: top,
        width: 100,
        height: 40,
        top,
        left,
        right: left + 100,
        bottom: top + 40,
        toJSON: () => ({}),
      });
      parent.appendChild(el);
      return el;
    };
    const a = place('a', 100, 0);
    place('b', 0, 0);
    place('c', 100, 50);
    place('d', 0, 50);
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    ghost.getBoundingClientRect = () => ({
      x: 130,
      y: 35,
      width: 40,
      height: 20,
      top: 35,
      left: 130,
      right: 170,
      bottom: 55,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, a);
    expect(result.anchor).toBe(a);
    expect(result.edge).toBe('bottom');
    expect(result.dist).toBe('c');
  });

  test('纵向反向布局时，视觉下半部分对应文档顺序的前面', () => {
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = 'column-reverse';
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.getBoundingClientRect = () => rect((2 - index) * 100, 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_c';
    ghost.getBoundingClientRect = () => rect(110, 100);
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const down = util.resolveSortInsertion(ghost, els[2]);
    expect(down.anchor).toBe(els[1]);
    expect(down.edge).toBe('bottom');
    expect(down).toMatchObject({ src: 'c', dist: 'b' });

    ghost.getBoundingClientRect = () => rect(100, 40);
    const up = util.resolveSortInsertion(ghost, els[0]);
    expect(up.anchor).toBe(els[1]);
    expect(up.edge).toBe('top');
    expect(up).toMatchObject({ src: 'a', dist: 'b' });
  });

  test('纵向换行时在同一列按上下插入', () => {
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = 'column';
    parent.style.flexWrap = 'wrap';
    const place = (id: string, left: number, top: number) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.getBoundingClientRect = () => ({
        x: left,
        y: top,
        width: 100,
        height: 40,
        top,
        left,
        right: left + 100,
        bottom: top + 40,
        toJSON: () => ({}),
      });
      parent.appendChild(el);
      return el;
    };
    const a = place('a', 0, 0);
    const b = place('b', 0, 40);
    place('c', 100, 0);
    const e = place('e', 100, 40);
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    ghost.getBoundingClientRect = () => ({
      x: 20,
      y: 60,
      width: 40,
      height: 20,
      top: 60,
      left: 20,
      right: 60,
      bottom: 80,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const inside = util.resolveSortInsertion(ghost, a);
    expect(inside.anchor).toBe(b);
    expect(inside.edge).toBe('bottom');
    expect(inside).toMatchObject({ src: 'a', dist: 'b' });

    ghost.getBoundingClientRect = () => ({
      x: 120,
      y: 60,
      width: 40,
      height: 20,
      top: 60,
      left: 120,
      right: 160,
      bottom: 80,
      toJSON: () => ({}),
    });
    const nextColumn = util.resolveSortInsertion(ghost, a);
    expect(nextColumn.anchor).toBe(e);
    expect(nextColumn.edge).toBe('bottom');
    expect(nextColumn).toMatchObject({ src: 'a', dist: 'e' });
  });

  test('拖出最后一列时，竖线在列尾右侧并插到末尾', () => {
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = 'column';
    parent.style.flexWrap = 'wrap';
    const place = (id: string, left: number, top: number) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.getBoundingClientRect = () => ({
        x: left,
        y: top,
        width: 100,
        height: 40,
        top,
        left,
        right: left + 100,
        bottom: top + 40,
        toJSON: () => ({}),
      });
      parent.appendChild(el);
      return el;
    };
    const a = place('a', 0, 0);
    place('b', 0, 40);
    const d = place('d', 100, 40);
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_a';
    ghost.getBoundingClientRect = () => ({
      x: 220,
      y: 10,
      width: 40,
      height: 20,
      top: 10,
      left: 220,
      right: 260,
      bottom: 30,
      toJSON: () => ({}),
    });
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveSortInsertion(ghost, a);
    expect(result.anchor).toBe(d);
    expect(result.edge).toBe('right');
    expect(result).toMatchObject({ src: 'a', dist: 'd' });
  });
});

describe('pickFlowEdge', () => {
  const column = () => {
    const parent = globalThis.document.createElement('div');
    const els = ['a', 'b', 'c'].map((id) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      parent.appendChild(el);
      return el;
    });
    globalThis.document.body.appendChild(parent);
    return els;
  };

  test('纵向往下跟最后一个，往上跟第一个', () => {
    const els = column();
    expect(util.pickFlowEdge(els, 0, 20)).toBe(els[2]);
    expect(util.pickFlowEdge(els, 0, -20)).toBe(els[0]);
  });

  test('没有位移时跟第一个', () => {
    const els = column();
    expect(util.pickFlowEdge(els, 0, 0)).toBe(els[0]);
  });

  test('横向反向时，往视觉左侧是文档顺序的后面', () => {
    const parent = globalThis.document.createElement('div');
    parent.style.display = 'flex';
    parent.style.flexDirection = 'row-reverse';
    const els = ['a', 'b'].map((id) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      parent.appendChild(el);
      return el;
    });
    globalThis.document.body.appendChild(parent);
    expect(util.pickFlowEdge(els, -10, 0)).toBe(els[1]);
    expect(util.pickFlowEdge(els, 10, 0)).toBe(els[0]);
  });
});

describe('resolveGroupSortInsertion', () => {
  const rect = (top: number, height = 100): DOMRect => ({
    x: 0,
    y: top,
    width: 100,
    height,
    top,
    left: 0,
    right: 100,
    bottom: top + height,
    toJSON: () => ({}),
  });

  const setupColumn = () => {
    const parent = globalThis.document.createElement('div');
    const els = ['a', 'b', 'c', 'd'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.getBoundingClientRect = () => rect(index * 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_group';
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);
    return { els, ghost };
  };

  test('整组移到锚点后面，组内相对顺序不变', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(220);
    const result = util.resolveGroupSortInsertion(ghost, [els[0], els[1]]);
    expect(result.anchor).toBe(els[2]);
    expect(result.edge).toBe('bottom');
    expect(result.srcIds).toEqual(['a', 'b']);
    expect(result.index).toBe(3);
    expect(result.moved).toBe(true);
  });

  test('预览还在选中组上时不改变顺序', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(20);
    const result = util.resolveGroupSortInsertion(ghost, [els[0], els[1]]);
    expect(result.moved).toBe(false);
    expect(result.srcIds).toEqual(['a', 'b']);
  });

  test('不相邻的选中节点落到目标前，仍按原文档顺序排在一起', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(0);
    const result = util.resolveGroupSortInsertion(ghost, [els[1], els[3]]);
    expect(result.srcIds).toEqual(['b', 'd']);
    expect(result.index).toBe(0);
    expect(result.moved).toBe(true);
  });

  test('插入线和单选拖动被抓住的那一个节点一致', () => {
    const { els, ghost } = setupColumn();
    ghost.getBoundingClientRect = () => rect(220);
    const single = util.resolveSortInsertion(ghost, els[1]);
    const group = util.resolveGroupSortInsertion(ghost, [els[0], els[1], els[3]], els[1]);
    expect(group.anchor).toBe(single.anchor);
    expect(group.edge).toBe(single.edge);
    expect(group.srcIds).toEqual(['a', 'b', 'd']);
  });

  test('fixed 兄弟占着下标，整组按完整兄弟列表插入', () => {
    const parent = globalThis.document.createElement('div');
    const fixed = globalThis.document.createElement('div');
    fixed.dataset.tmagicId = 'fixed';
    fixed.style.position = 'fixed';
    fixed.getBoundingClientRect = () => rect(0, 0);
    parent.appendChild(fixed);
    const els = ['a', 'b', 'c'].map((id, index) => {
      const el = globalThis.document.createElement('div');
      el.dataset.tmagicId = id;
      el.style.position = 'static';
      el.getBoundingClientRect = () => rect(index * 100);
      parent.appendChild(el);
      return el;
    });
    const ghost = globalThis.document.createElement('div');
    ghost.dataset.tmagicId = 'ghost_el_group';
    ghost.getBoundingClientRect = () => rect(220);
    parent.appendChild(ghost);
    globalThis.document.body.appendChild(parent);

    const result = util.resolveGroupSortInsertion(ghost, [els[0], els[1]]);
    expect(result.srcIds).toEqual(['a', 'b']);
    expect(result.index).toBe(4);
    expect(result.moved).toBe(true);
  });
});

describe('scrollElementIntoView', () => {
  const makeDomRect = (partial: Partial<DOMRect>): DOMRect => ({
    x: partial.x ?? partial.left ?? 0,
    y: partial.y ?? partial.top ?? 0,
    width: partial.width ?? 0,
    height: partial.height ?? 0,
    top: partial.top ?? 0,
    left: partial.left ?? 0,
    right: partial.right ?? 0,
    bottom: partial.bottom ?? 0,
    toJSON: () => ({}),
  });

  const createScrollContainer = () => {
    const container = globalThis.document.createElement('div');
    container.style.overflow = 'auto';
    globalThis.document.body.appendChild(container);
    Object.defineProperty(container, 'clientHeight', { value: 300, configurable: true });
    Object.defineProperty(container, 'scrollTop', { value: 0, writable: true, configurable: true });
    container.getBoundingClientRect = () =>
      makeDomRect({ left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300 });
    return container;
  };

  const createTarget = (rect: Partial<DOMRect>) => {
    const el = globalThis.document.createElement('div');
    el.getBoundingClientRect = () => makeDomRect(rect);
    return el;
  };

  test('元素在可视区域下方时，向下滚动最小距离', () => {
    const container = createScrollContainer();
    const el = createTarget({ top: 500, bottom: 600, height: 100 });

    util.scrollElementIntoView(el, container);

    // 600 - 300 = 300
    expect(container.scrollTop).toBe(300);
  });

  test('元素在可视区域上方时，向上滚动', () => {
    const container = createScrollContainer();
    container.scrollTop = 200;
    const el = createTarget({ top: -100, bottom: 0, height: 100 });

    util.scrollElementIntoView(el, container);

    expect(container.scrollTop).toBe(100);
  });

  test('元素已在可视区域内时不滚动', () => {
    const container = createScrollContainer();
    const el = createTarget({ top: 50, bottom: 150, height: 100 });

    util.scrollElementIntoView(el, container);

    expect(container.scrollTop).toBe(0);
  });

  test('元素高于可视区域时优先让顶部可见', () => {
    const container = createScrollContainer();
    const el = createTarget({ top: 500, bottom: 1200, height: 700 });

    util.scrollElementIntoView(el, container);

    // 对齐顶部滚动 500，而不是 1200 - 300 = 900
    expect(container.scrollTop).toBe(500);
  });

  test('容器为文档滚动元素时，以窗口视口为可视区域', () => {
    const docEl = globalThis.document.documentElement;
    const originalDescriptor = Object.getOwnPropertyDescriptor(docEl, 'scrollTop');
    Object.defineProperty(docEl, 'scrollTop', { value: 0, writable: true, configurable: true });

    try {
      const el = createTarget({ top: 1000, bottom: 1100, height: 100 });

      util.scrollElementIntoView(el, docEl);

      // jsdom 默认 innerHeight 为 768：1100 - 768 = 332
      expect(docEl.scrollTop).toBe(globalThis.innerHeight > 0 ? 1100 - globalThis.innerHeight : 0);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(docEl, 'scrollTop', originalDescriptor);
      }
    }
  });
});

describe('isDocumentVisible', () => {
  test('文档为空时视为可见', () => {
    expect(util.isDocumentVisible(null)).toBe(true);
    expect(util.isDocumentVisible(undefined)).toBe(true);
  });

  test('visibilityState 为 hidden 时不可见', () => {
    const doc = { visibilityState: 'hidden' } as unknown as Document;
    expect(util.isDocumentVisible(doc)).toBe(false);
  });

  test('visibilityState 为 visible / prerender 时可见', () => {
    expect(util.isDocumentVisible({ visibilityState: 'visible' } as unknown as Document)).toBe(true);
    expect(util.isDocumentVisible({ visibilityState: 'prerender' } as unknown as Document)).toBe(true);
  });
});

describe('isElementVisible', () => {
  beforeEach(() => {
    globalThis.document.body.innerHTML = '';
  });

  test('未挂载到文档时不可见', () => {
    const el = globalThis.document.createElement('div');
    expect(util.isElementVisible(el)).toBe(false);
  });

  test('空值时不可见', () => {
    expect(util.isElementVisible(null)).toBe(false);
    expect(util.isElementVisible(undefined)).toBe(false);
  });

  test('挂载到文档时可见', () => {
    const el = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(el);
    expect(util.isElementVisible(el)).toBe(true);
  });

  test('自身 display: none 时不可见', () => {
    const el = globalThis.document.createElement('div');
    el.style.display = 'none';
    globalThis.document.body.appendChild(el);
    expect(util.isElementVisible(el)).toBe(false);
  });

  test('祖先 display: none 时不可见', () => {
    const parent = globalThis.document.createElement('div');
    const el = globalThis.document.createElement('div');
    parent.appendChild(el);
    globalThis.document.body.appendChild(parent);
    parent.style.display = 'none';
    expect(util.isElementVisible(el)).toBe(false);
  });

  test('visibility: hidden 时不可见', () => {
    const el = globalThis.document.createElement('div');
    el.style.visibility = 'hidden';
    globalThis.document.body.appendChild(el);
    expect(util.isElementVisible(el)).toBe(false);
  });

  test('支持 checkVisibility 时以浏览器结果为准', () => {
    const el = globalThis.document.createElement('div');
    globalThis.document.body.appendChild(el);
    const checkVisibility = vi.fn(() => false);
    Object.defineProperty(el, 'checkVisibility', { value: checkVisibility, configurable: true });

    expect(util.isElementVisible(el)).toBe(false);
    expect(checkVisibility).toHaveBeenCalledWith({ checkVisibilityCSS: true });
  });
});
