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

import { cloneDeep } from 'lodash-es';

/** 各历史栈 index 0 的 initial 是撤销下限（见 utils/history.ts 的 undoFloor），裁剪时不能把它挤掉。 */
const isInitialStep = (step: any): boolean => step?.opType === 'initial';

/** 「整体设置 root」产生的记录（见 BaseStepValue.rootStep），裁剪时保留，避免源码保存 / 外部重设 DSL 的记录被挤掉。 */
const isRootStep = (step: any): boolean => step?.rootStep === true;

/**
 * 容量按「真实步骤数」计算：index 0 的 initial 基线额外占一个位置，不挤掉真实记录。
 * 只要真实步骤没超限，最老一条的 oldSchema 仍指向加载时的 DSL，「回到初始」就是可达的。
 */
const maxLength = (list: any[], listMaxSize: number): number => listMaxSize + (isInitialStep(list[0]) ? 1 : 0);

/**
 * 真实步骤被裁掉后撤销链已断，「回到初始」不再可达；在基线上留痕，供历史面板如实提示。
 * 无基线时没有初始行可提示，直接跳过。
 */
const markInitialUnreachable = (list: any[]): void => {
  const marker = list[0];
  if (!isInitialStep(marker)) return;
  marker.extra = { ...(marker.extra ?? {}), initialReachable: false };
};

// #region SerializedUndoRedo
/**
 * UndoRedo 栈的可序列化快照，用于持久化（如写入 IndexedDB）后再还原。
 */
export interface SerializedUndoRedo<T = any> {
  /** 栈内全部元素（按时间正序，索引 0 为最早一步）。 */
  elementList: T[];
  /** 游标位置（已应用步骤数量）。 */
  listCursor: number;
  /** 栈容量上限。 */
  listMaxSize: number;
  /** 「回到初始」是否可达：容量裁剪删掉已应用的真实步骤后为 false，旧快照缺省视为 true。 */
  initialReachable?: boolean;
}
// #endregion SerializedUndoRedo

// #region UndoRedo
export class UndoRedo<T = any> {
  /**
   * 由 {@link UndoRedo.serialize} 产出的快照重建一个 UndoRedo 实例。
   * 游标会被夹紧到 [0, length] 区间，避免脏数据导致越界。
   *
   * @param options.isSavedStep 可选谓词：若提供，则把游标定位到「最近一条满足该谓词的记录」之后
   *   （即恢复到最近一个已保存点）；找不到匹配记录时退回快照中的原游标。
   */
  public static fromSerialized<T = any>(
    data: SerializedUndoRedo<T>,
    options: { isSavedStep?: (element: T) => boolean } = {},
  ): UndoRedo<T> {
    const undoRedo = new UndoRedo<T>(data.listMaxSize);
    undoRedo.initialReachable = data.initialReachable !== false;
    const list = Array.isArray(data.elementList) ? data.elementList.map((item) => cloneDeep(item)) : [];
    let cursor = Number.isFinite(data.listCursor) ? data.listCursor : list.length;

    // 还原不是「保存」，因此不做容量裁剪：超限的记录保留到下一次 markSaved 才裁（见 trim）。
    // 若指定了「已保存」谓词，则把游标移动到最近一条已保存记录之后。
    if (options.isSavedStep) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (options.isSavedStep(list[i])) {
          cursor = i + 1;
          break;
        }
      }
    }

    undoRedo.elementList = list;
    undoRedo.listCursor = Math.max(0, Math.min(cursor, list.length));
    return undoRedo;
  }

  private elementList: T[];
  private listCursor: number;
  private listMaxSize: number;
  /** 容量裁剪是否删掉过已应用的真实步骤（撤销链已断，「回到初始」不可达）。 */
  private initialReachable = true;

  constructor(listMaxSize = 1000) {
    const minListMaxSize = 2;
    this.elementList = [];
    this.listCursor = 0;
    this.listMaxSize = listMaxSize > minListMaxSize ? listMaxSize : minListMaxSize;
  }

  /**
   * 导出当前栈的可序列化快照（深克隆，避免外部改动污染内部状态）。
   * 配合 {@link UndoRedo.fromSerialized} 可在持久化后完整还原撤销/重做栈。
   */
  public serialize(): SerializedUndoRedo<T> {
    return {
      elementList: this.elementList.map((item) => cloneDeep(item)),
      listCursor: this.listCursor,
      listMaxSize: this.listMaxSize,
      initialReachable: this.initialReachable,
    };
  }

  public pushElement(element: T): void {
    // 新元素进来时，把游标之外的元素全部丢弃，并把新元素放进来
    this.elementList.splice(this.listCursor, this.elementList.length - this.listCursor, cloneDeep(element));
    this.listCursor += 1;
    // 入栈不裁剪：保存之前即使超过容量也保留全部记录，等保存后由 trim() 收敛到容量上限。
  }

  /**
   * 把栈裁剪到容量上限（`listMaxSize` 条真实步骤，index 0 的 initial 基线额外占一个位置）。
   *
   * 只在保存后调用（见 historyService.markSaved）：保存前不裁剪，避免用户还没落库就丢掉可撤销的历史。
   * 从最旧的记录开始删，且**永不删除** initial 基线与「整体设置 root」产生的记录（`rootStep`）；
   * 受保护记录本身占满容量时栈保持超限。
   * 删掉已应用的真实步骤后撤销链断开，栈被标记为「初始不可达」；只删掉重做区记录时仍视为可达。
   */
  public trim(): void {
    let overflow = this.elementList.length - maxLength(this.elementList, this.listMaxSize);
    let removedApplied = false;

    for (let index = 0; index < this.elementList.length && overflow > 0;) {
      const step = this.elementList[index];
      if (isInitialStep(step) || isRootStep(step)) {
        index += 1;
        continue;
      }
      this.elementList.splice(index, 1);
      overflow -= 1;
      // 删掉的是游标之前（已应用）的记录：游标随列表同步左移；重做区被删不影响已应用步骤数量
      if (index < this.listCursor) {
        this.listCursor -= 1;
        removedApplied = true;
      }
    }

    if (removedApplied) {
      this.initialReachable = false;
      markInitialUnreachable(this.elementList);
    }
  }

  public canUndo(): boolean {
    return this.listCursor > 0;
  }

  /** 返回被撤销的操作 */
  public undo(): T | null {
    if (!this.canUndo()) {
      return null;
    }
    this.listCursor -= 1;
    return cloneDeep(this.elementList[this.listCursor]);
  }

  public canRedo() {
    return this.elementList.length > this.listCursor;
  }

  /** 返回被重做的操作 */
  public redo(): T | null {
    if (!this.canRedo()) {
      return null;
    }
    const element = cloneDeep(this.elementList[this.listCursor]);
    this.listCursor += 1;
    return element;
  }

  public getCurrentElement(): T | null {
    if (this.listCursor < 1) {
      return null;
    }
    return cloneDeep(this.elementList[this.listCursor - 1]);
  }

  /**
   * 用 `element` 替换当前游标所在元素（cursor - 1），并丢弃其后的重做尾部（与 {@link pushElement} 的丢尾一致），
   * 游标位置保持不变（元素数量不增）。cursor 为 0（无已应用元素）时不做任何操作并返回 false。
   * 用于「连续同类记录合并」等就地替换最新一条的场景。
   */
  public replaceCurrentElement(element: T): boolean {
    if (this.listCursor < 1) return false;
    this.elementList.splice(this.listCursor - 1, this.elementList.length - (this.listCursor - 1), cloneDeep(element));
    return true;
  }

  /**
   * 对当前游标所在元素（cursor - 1）做就地更新；cursor 为 0（全部已撤销）时不做任何操作。
   * 用于给「当前步骤」打标记（如标记为已保存）等元数据写入场景。
   */
  public updateCurrentElement(updater: (element: T) => void): void {
    if (this.listCursor < 1) return;
    updater(this.elementList[this.listCursor - 1]);
  }

  /** 对栈内全部元素做就地更新。用于批量清理元数据（如清空所有元素的已保存标记）。 */
  public updateElements(updater: (element: T, index: number) => void): void {
    this.elementList.forEach(updater);
  }

  /**
   * 返回栈内全部元素的浅克隆数组（按时间顺序，索引 0 为最早一步）。
   * 仅用于历史面板等只读展示场景，不应直接修改返回值。
   */
  public getElementList(): T[] {
    return this.elementList.slice();
  }

  /**
   * 当前游标位置：表示已应用的步骤数量。
   * - cursor === 0 表示全部已撤销
   * - cursor === length 表示已重做到末尾
   * 历史面板用于区分"已应用 / 已撤销"两段。
   */
  public getCursor(): number {
    return this.listCursor;
  }

  /** 栈内总步数。 */
  public getLength(): number {
    return this.elementList.length;
  }

  /** 「回到初始」是否可达：容量裁剪删掉已应用的真实步骤后撤销链断开，返回 false。 */
  public isInitialReachable(): boolean {
    return this.initialReachable;
  }
}
// #endregion UndoRedo
