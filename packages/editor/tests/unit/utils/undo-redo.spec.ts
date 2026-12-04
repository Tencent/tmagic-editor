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
import { beforeEach, describe, expect, test } from 'vitest';

import { UndoRedo } from '@editor/utils/undo-redo';

describe('undo', () => {
  let undoRedo: UndoRedo;

  beforeEach(() => {
    undoRedo = new UndoRedo();
  });

  test('can not undo: empty list', () => {
    expect(undoRedo.canUndo()).toBe(false);
    expect(undoRedo.undo()).toEqual(null);
  });

  test('can undo after one push', () => {
    undoRedo.pushElement({ a: 1 });
    expect(undoRedo.canUndo()).toBe(true);
    expect(undoRedo.undo()).toEqual({ a: 1 });
    expect(undoRedo.canUndo()).toBe(false);
  });

  test('can undo returns the operation being undone', () => {
    undoRedo.pushElement({ a: 1 });
    undoRedo.pushElement({ a: 2 });
    expect(undoRedo.canUndo()).toBe(true);
    expect(undoRedo.undo()).toEqual({ a: 2 });
    expect(undoRedo.canUndo()).toBe(true);
    expect(undoRedo.undo()).toEqual({ a: 1 });
    expect(undoRedo.canUndo()).toBe(false);
  });
});

describe('redo', () => {
  let undoRedo: UndoRedo;

  beforeEach(() => {
    undoRedo = new UndoRedo();
  });

  test('can not redo: empty list', () => {
    expect(undoRedo.canRedo()).toBe(false);
    expect(undoRedo.redo()).toBe(null);
  });

  test('can not redo: no undo', () => {
    for (let i = 0; i < 5; i++) {
      undoRedo.pushElement({ a: i });
      expect(undoRedo.canRedo()).toBe(false);
      expect(undoRedo.redo()).toBe(null);
    }
  });

  test('can not redo: undo and push', () => {
    undoRedo.pushElement({ a: 1 });
    undoRedo.pushElement({ a: 2 });
    undoRedo.undo();
    undoRedo.pushElement({ a: 3 });
    expect(undoRedo.canRedo()).toBe(false);
    expect(undoRedo.redo()).toEqual(null);
  });

  test('can not redo: redo end', () => {
    undoRedo.pushElement({ a: 1 });
    undoRedo.pushElement({ a: 2 });
    undoRedo.undo();
    undoRedo.undo();
    undoRedo.redo();
    undoRedo.redo();

    expect(undoRedo.canRedo()).toBe(false);
    expect(undoRedo.redo()).toEqual(null);
  });

  test('can redo', () => {
    undoRedo.pushElement({ a: 1 });
    undoRedo.pushElement({ a: 2 });
    undoRedo.undo();
    undoRedo.undo();

    expect(undoRedo.canRedo()).toBe(true);
    expect(undoRedo.redo()).toEqual({ a: 1 });
    expect(undoRedo.canRedo()).toBe(true);
    expect(undoRedo.redo()).toEqual({ a: 2 });
  });
});

describe('get current element', () => {
  let undoRedo: UndoRedo;

  beforeEach(() => {
    undoRedo = new UndoRedo();
  });

  test('no element', () => {
    expect(undoRedo.getCurrentElement()).toEqual(null);
  });

  test('has element', () => {
    undoRedo.pushElement({ a: 1 });
    expect(undoRedo.getCurrentElement()).toEqual({ a: 1 });
  });
});

describe('list max size', () => {
  let undoRedo: UndoRedo;
  const listMaxSize = 100;

  beforeEach(() => {
    undoRedo = new UndoRedo(listMaxSize);
  });

  test('默认容量为 1000', () => {
    expect(new UndoRedo().serialize().listMaxSize).toBe(1000);
  });

  test('保存前超限也不裁剪：记录与游标完整保留', () => {
    for (let i = 0; i <= listMaxSize; i++) {
      undoRedo.pushElement({ a: i });
    }

    expect(undoRedo.getLength()).toBe(listMaxSize + 1);
    expect(undoRedo.getCurrentElement()).toEqual({ a: listMaxSize });
    expect(undoRedo.canRedo()).toBe(false);
    expect(undoRedo.canUndo()).toBe(true);
    expect(undoRedo.isInitialReachable()).toBe(true);
  });

  test('trim 后收敛到容量上限并标记初始不可达', () => {
    for (let i = 0; i <= listMaxSize; i++) {
      undoRedo.pushElement({ a: i });
    }
    undoRedo.trim();

    expect(undoRedo.getLength()).toBe(listMaxSize);
    expect(undoRedo.getElementList()[0]).toEqual({ a: 1 });
    expect(undoRedo.getCursor()).toBe(listMaxSize);
    expect(undoRedo.isInitialReachable()).toBe(false);
  });

  test('trim 后撤销到底停在剩余最老一条', () => {
    for (let i = 0; i <= listMaxSize; i++) {
      undoRedo.pushElement({ a: i });
    }
    undoRedo.trim();
    for (let i = 0; i < listMaxSize; i++) {
      undoRedo.undo();
    }

    expect(undoRedo.canUndo()).toBe(false);
    expect(undoRedo.getCurrentElement()).toEqual(null);
  });

  test('真实步骤未超限时 trim 不删记录，基线不占名额', () => {
    undoRedo.pushElement({ opType: 'initial' });
    for (let i = 0; i < listMaxSize; i++) {
      undoRedo.pushElement({ a: i, oldSchema: i === 0 ? 'initial-dsl' : `before-${i}` });
    }
    undoRedo.trim();

    expect(undoRedo.getLength()).toBe(listMaxSize + 1);
    expect(undoRedo.getElementList()[0]).toEqual({ opType: 'initial' });
    // 撤到底时仍能从最老一步回到加载时的 DSL
    expect((undoRedo.getElementList()[1] as any).oldSchema).toBe('initial-dsl');
    expect(undoRedo.isInitialReachable()).toBe(true);
  });

  test('真实步骤超限时 trim 裁掉最老一条并标记初始不可达', () => {
    undoRedo.pushElement({ opType: 'initial' });
    for (let i = 0; i <= listMaxSize; i++) {
      undoRedo.pushElement({ a: i, oldSchema: i === 0 ? 'initial-dsl' : `before-${i}` });
    }
    undoRedo.trim();

    expect(undoRedo.getLength()).toBe(listMaxSize + 1);
    expect(undoRedo.getElementList()[0]).toEqual({ opType: 'initial', extra: { initialReachable: false } });
    expect(undoRedo.getElementList().filter((step: any) => step.opType === 'initial')).toHaveLength(1);
    // 被裁掉的是最早的真实记录，基线仍在 index 0
    expect((undoRedo.getElementList()[1] as any).a).toBe(1);
    expect((undoRedo.getElementList()[1] as any).oldSchema).toBe('before-1');
  });

  test('trim 不删除 set root 产生的记录', () => {
    const small = new UndoRedo<any>(2);
    small.pushElement({ opType: 'initial' });
    small.pushElement({ a: 1, rootStep: true });
    small.pushElement({ a: 2 });
    small.pushElement({ a: 3 });
    small.pushElement({ a: 4 });
    small.trim();

    // 容量 3（基线 + 2 条真实步骤）：只删最旧的可删记录 a2、a3，基线与 root 记录保留
    expect(small.getElementList()).toEqual([
      { opType: 'initial', extra: { initialReachable: false } },
      { a: 1, rootStep: true },
      { a: 4 },
    ]);
    expect(small.getCursor()).toBe(3);
  });

  test('受保护记录占满容量时 trim 保持超限', () => {
    const small = new UndoRedo<any>(2);
    small.pushElement({ opType: 'initial' });
    small.pushElement({ a: 1, rootStep: true });
    small.pushElement({ a: 2, rootStep: true });
    small.pushElement({ a: 3, rootStep: true });
    small.trim();

    expect(small.getLength()).toBe(4);
    expect(small.isInitialReachable()).toBe(true);
  });

  test('trim 只删掉重做区记录时不标记初始不可达', () => {
    const small = new UndoRedo<any>(2);
    small.pushElement({ opType: 'initial' });
    small.pushElement({ a: 1, rootStep: true });
    small.pushElement({ a: 2 });
    small.pushElement({ a: 3 });
    small.undo();
    small.undo(); // cursor = 2，a2 / a3 都在重做区
    small.trim();

    // 容量 3：删掉最旧的可删记录 a2（在重做区），游标与可达状态不变
    expect(small.getElementList()).toEqual([{ opType: 'initial' }, { a: 1, rootStep: true }, { a: 3 }]);
    expect(small.getCursor()).toBe(2);
    expect(small.isInitialReachable()).toBe(true);
  });

  test('listMaxSize 小于最小值时回退到最小值 2', () => {
    const small = new UndoRedo(1);
    small.pushElement({ a: 1 });
    small.pushElement({ a: 2 });
    small.pushElement({ a: 3 });
    expect(small.getCurrentElement()).toEqual({ a: 3 });
    small.trim();
    expect(small.getLength()).toBe(2);
    expect(small.undo()).toEqual({ a: 3 });
    expect(small.undo()).toEqual({ a: 2 });
    expect(small.canUndo()).toBe(false);
  });
});

describe('updateCurrentElement / updateElements', () => {
  test('updateCurrentElement 就地更新当前游标元素', () => {
    const undoRedo = new UndoRedo();
    undoRedo.pushElement({ a: 1 });
    undoRedo.pushElement({ a: 2 });
    undoRedo.updateCurrentElement((el: any) => {
      el.saved = true;
    });
    expect(undoRedo.getCurrentElement()).toEqual({ a: 2, saved: true });
    // 撤销后当前元素是更早的那条，不应被标记
    expect(undoRedo.undo()).toEqual({ a: 2, saved: true });
    expect(undoRedo.getCurrentElement()).toEqual({ a: 1 });
  });

  test('updateCurrentElement 在 cursor 为 0 时不做任何操作', () => {
    const undoRedo = new UndoRedo();
    undoRedo.pushElement({ a: 1 });
    undoRedo.undo();
    let called = false;
    undoRedo.updateCurrentElement(() => {
      called = true;
    });
    expect(called).toBe(false);
  });

  test('updateElements 遍历就地更新全部元素', () => {
    const undoRedo = new UndoRedo();
    undoRedo.pushElement({ a: 1, saved: true });
    undoRedo.pushElement({ a: 2 });
    undoRedo.updateElements((el: any) => {
      el.saved = false;
    });
    const list = undoRedo.getElementList() as any[];
    expect(list.every((el) => el.saved === false)).toBe(true);
  });
});

describe('serialize / fromSerialized', () => {
  test('serialize 导出快照并 fromSerialized 完整还原（含游标）', () => {
    const undoRedo = new UndoRedo(50);
    undoRedo.pushElement({ a: 1 });
    undoRedo.pushElement({ a: 2 });
    undoRedo.pushElement({ a: 3 });
    undoRedo.undo(); // cursor = 2

    const data = undoRedo.serialize();
    expect(data.elementList).toHaveLength(3);
    expect(data.listCursor).toBe(2);
    expect(data.listMaxSize).toBe(50);

    const restored = UndoRedo.fromSerialized(data);
    expect(restored.getCursor()).toBe(2);
    expect(restored.getLength()).toBe(3);
    expect(restored.getCurrentElement()).toEqual({ a: 2 });
    expect(restored.canRedo()).toBe(true);
    expect(restored.redo()).toEqual({ a: 3 });
  });

  test('serialize 为深克隆，修改原栈不影响快照', () => {
    const undoRedo = new UndoRedo();
    const el: any = { a: 1 };
    undoRedo.pushElement(el);
    const data = undoRedo.serialize();
    undoRedo.updateCurrentElement((cur: any) => {
      cur.a = 999;
    });
    expect((data.elementList[0] as any).a).toBe(1);
  });

  test('fromSerialized 不做容量裁剪：超限记录与游标原样还原', () => {
    const elementList = [{ opType: 'initial' }, ...Array.from({ length: 120 }, (_, i) => ({ a: i }))];
    const restored = UndoRedo.fromSerialized({
      elementList,
      listCursor: elementList.length,
      listMaxSize: 100,
    });
    // 还原不是「保存」，超限的记录留到下一次 markSaved 才裁
    expect(restored.getLength()).toBe(121);
    expect(restored.getElementList()[0]).toEqual({ opType: 'initial' });
    expect(restored.getElementList()[1]).toEqual({ a: 0 });
    expect(restored.getCursor()).toBe(121);
    expect(restored.isInitialReachable()).toBe(true);
  });

  test('trim 游标只回退「被删且位于原游标之前」的条数', () => {
    const restored = UndoRedo.fromSerialized({
      elementList: [{ opType: 'initial' }, { a: 1 }, { a: 2 }, { a: 3 }, { a: 4 }],
      listCursor: 2,
      listMaxSize: 2,
    });
    restored.trim();
    // 容量 3，删 index 1、2；只有 index 1 在原游标之前，游标 2 -> 1 而不是 2 - 2 = 0
    expect(restored.getCursor()).toBe(1);
    expect(restored.getElementList()).toEqual([
      { opType: 'initial', extra: { initialReachable: false } },
      { a: 3 },
      { a: 4 },
    ]);
    // 基线仍为「已应用」，下一次重做不会先重放空的 initial
    expect(restored.redo()).toEqual({ a: 3 });
  });

  test('无基线的栈 trim 后也标记初始不可达', () => {
    const small = new UndoRedo<any>(2);
    for (let i = 0; i < 3; i += 1) small.pushElement({ a: i });
    small.trim();

    expect(small.getElementList()[0]).toEqual({ a: 1 });
    expect(small.isInitialReachable()).toBe(false);
  });

  test('initialReachable 随 serialize / fromSerialized 往返保留', () => {
    const small = new UndoRedo<any>(2);
    small.pushElement({ opType: 'initial' });
    for (let i = 0; i < 3; i += 1) small.pushElement({ a: i });
    small.trim();
    expect(small.isInitialReachable()).toBe(false);

    expect(small.serialize().initialReachable).toBe(false);
    expect(UndoRedo.fromSerialized(small.serialize()).isInitialReachable()).toBe(false);
  });

  test('fromSerialized 超出 listMaxSize 时不裁剪', () => {
    const restored = UndoRedo.fromSerialized({
      elementList: [{ a: 1 }, { a: 2 }, { a: 3 }, { a: 4 }],
      listCursor: 4,
      listMaxSize: 2,
    });
    expect(restored.getLength()).toBe(4);
    expect(restored.getElementList()).toEqual([{ a: 1 }, { a: 2 }, { a: 3 }, { a: 4 }]);
    expect(restored.getCursor()).toBe(4);
  });

  test('fromSerialized 游标越界时夹紧到 [0, length]', () => {
    const restored = UndoRedo.fromSerialized({
      elementList: [{ a: 1 }, { a: 2 }],
      listCursor: 99,
      listMaxSize: 100,
    });
    expect(restored.getCursor()).toBe(2);
  });

  test('fromSerialized isSavedStep 把游标定位到最近一条已保存记录之后', () => {
    const restored = UndoRedo.fromSerialized<{ a: number; saved?: boolean }>(
      {
        elementList: [{ a: 1 }, { a: 2, saved: true }, { a: 3 }, { a: 4 }],
        listCursor: 4,
        listMaxSize: 100,
      },
      { isSavedStep: (el) => el.saved === true },
    );
    // 最近一条已保存记录在 index 1，游标应为 2
    expect(restored.getCursor()).toBe(2);
    expect(restored.getCurrentElement()).toEqual({ a: 2, saved: true });
  });

  test('fromSerialized isSavedStep 无匹配时退回原游标', () => {
    const restored = UndoRedo.fromSerialized<{ a: number; saved?: boolean }>(
      {
        elementList: [{ a: 1 }, { a: 2 }],
        listCursor: 1,
        listMaxSize: 100,
      },
      { isSavedStep: (el) => el.saved === true },
    );
    expect(restored.getCursor()).toBe(1);
  });
});
