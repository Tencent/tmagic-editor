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

import Moveable from 'moveable';

import { getIdFromEl } from '@tmagic/core';

import { DRAG_EL_ID_PREFIX, Mode, StageDragStatus } from './const';
import DragResizeHelper from './DragResizeHelper';
import MoveableOptionsManager from './MoveableOptionsManager';
import {
  DelayedMarkContainer,
  GetRenderDocument,
  MarkContainerEnd,
  MoveableOptionsManagerConfig,
  MultiDrEvents,
  StageMultiDragResizeConfig,
} from './types';
import { getMode, resolveGroupSortInsertion } from './util';

export default class StageMultiDragResize extends MoveableOptionsManager {
  /** 画布容器 */
  public container: HTMLElement;
  /** 多选:目标节点组 */
  public targetList: HTMLElement[] = [];
  /** Moveable多选拖拽类实例 */
  public moveableForMulti?: Moveable;
  public dragStatus: StageDragStatus = StageDragStatus.END;
  private dragResizeHelper: DragResizeHelper;
  private getRenderDocument: GetRenderDocument;
  private delayedMarkContainer: DelayedMarkContainer;
  private markContainerEnd: MarkContainerEnd;

  constructor(config: StageMultiDragResizeConfig) {
    const moveableOptionsManagerConfig: MoveableOptionsManagerConfig = {
      container: config.container,
      moveableOptions: config.moveableOptions,
      getRootContainer: config.getRootContainer,
    };
    super(moveableOptionsManagerConfig);

    this.delayedMarkContainer = config.delayedMarkContainer;
    this.markContainerEnd = config.markContainerEnd;
    this.container = config.container;
    this.getRenderDocument = config.getRenderDocument;

    this.dragResizeHelper = config.dragResizeHelper;

    this.on('update-moveable', () => {
      if (this.moveableForMulti) {
        this.updateMoveable();
      }
    });
  }

  /**
   * 多选
   * @param els
   */
  public multiSelect(els: HTMLElement[]): void {
    if (els.length === 0) {
      return;
    }
    this.mode = getMode(els[0]);
    this.targetList = els;
    this.dragResizeHelper.setMode(this.mode);

    this.dragResizeHelper.updateGroup(els);

    this.setElementGuidelines(this.targetList);

    this.moveableForMulti?.destroy();
    this.dragResizeHelper.clear();
    this.moveableForMulti = new Moveable(
      this.container,
      this.getOptions(true, {
        target: this.dragResizeHelper.getShadowEls(),
      }),
    );

    let timeout: NodeJS.Timeout | undefined;

    this.moveableForMulti
      .on('resizeGroupStart', (e) => {
        this.dragResizeHelper.onResizeGroupStart(e);
        this.dragStatus = StageDragStatus.START;
      })
      .on('resizeGroup', (e) => {
        this.dragResizeHelper.onResizeGroup(e);
        this.dragStatus = StageDragStatus.ING;
      })
      .on('resizeGroupEnd', () => {
        this.update(true);
        this.dragStatus = StageDragStatus.END;
      })
      .on('dragGroupStart', (e) => {
        this.dragResizeHelper.onDragGroupStart(e);
        this.dragStatus = StageDragStatus.START;
      })
      .on('dragGroup', (e) => {
        if (timeout) {
          globalThis.clearTimeout(timeout);
          timeout = undefined;
        }
        timeout = this.delayedMarkContainer(e.inputEvent, this.targetList);

        this.dragResizeHelper.onDragGroup(e);
        this.dragStatus = StageDragStatus.ING;
      })
      .on('dragGroupEnd', () => {
        if (timeout) {
          globalThis.clearTimeout(timeout);
          timeout = undefined;
        }
        const parentEl = this.markContainerEnd();
        // 流式多选只改兄弟顺序。写成 left/top 会让节点脱离文档流，松手后布局是乱的
        if (this.mode === Mode.SORTABLE && !parentEl) {
          if (this.dragStatus === StageDragStatus.ING) this.sort();
        } else {
          this.update(false, parentEl);
        }
        this.dragStatus = StageDragStatus.END;
        this.dragResizeHelper.destroyGhostEl();
      })
      .on('clickGroup', (e) => {
        const { inputTarget, targets } = e;
        // 如果有多个元素被选中，同时点击的元素在选中元素中的其中一项，可能是多选态切换为该元素的单选态，抛事件给上一层继续判断是否切换
        if (targets.length > 1 && targets.includes(inputTarget)) {
          const id = getIdFromEl()(inputTarget as HTMLElement)?.replace(DRAG_EL_ID_PREFIX, '');
          id && this.emit('change-to-select', id, e.inputEvent);
        }
      });
  }

  public canSelect(el: HTMLElement, selectedEl: HTMLElement | null): boolean {
    const currentTargetMode = getMode(el);
    let selectedElMode = '';

    if (this.targetList.length === 0 && selectedEl) {
      // 单选后添加到多选的情况
      selectedElMode = getMode(selectedEl);
    } else if (this.targetList.length > 0) {
      // 已加入多选列表的布局模式是一样的，取第一个判断
      selectedElMode = getMode(this.targetList[0]);
    }
    // 定位模式不同，不可混选
    if (currentTargetMode !== selectedElMode) {
      return false;
    }
    // 流式排序只在同一父节点内换顺序，跨父节点的选中落点对不上
    if (currentTargetMode === Mode.SORTABLE) {
      const selected = this.targetList[0] ?? selectedEl;
      if (selected?.parentElement && el.parentElement !== selected.parentElement) return false;
    }
    return true;
  }

  public updateMoveable(eleList = this.targetList) {
    if (!this.moveableForMulti) return;
    if (!eleList) throw new Error('未选中任何节点');

    this.targetList = eleList;
    // 节点还在原地挪了位置时，选中框要按新的几何位置重画，不能只 updateRect
    this.dragResizeHelper.updateGroup(eleList);

    const options = this.getOptions(true, {
      target: this.dragResizeHelper.getShadowEls(),
    });

    Object.entries(options).forEach(([key, value]) => {
      (this.moveableForMulti as any)[key] = value;
    });
    this.moveableForMulti.updateRect();
  }

  /**
   * 清除多选状态
   */
  public clearSelectStatus(): void {
    if (!this.moveableForMulti) return;
    this.dragResizeHelper.clearMultiSelectStatus();
    this.moveableForMulti.target = null;
    this.moveableForMulti.updateTarget();
    this.targetList = [];
  }

  /**
   * 销毁实例
   */
  public destroy(): void {
    this.moveableForMulti?.destroy();
    this.dragResizeHelper.destroy();
  }

  public on<Name extends keyof MultiDrEvents, Param extends MultiDrEvents[Name]>(
    eventName: Name,
    listener: (...args: Param) => void | Promise<void>,
  ) {
    return super.on(eventName, listener as any);
  }

  public emit<Name extends keyof MultiDrEvents, Param extends MultiDrEvents[Name]>(eventName: Name, ...args: Param) {
    return super.emit(eventName, ...args);
  }

  /**
   * 流式多选松手后，按组的第一或最后一个预览的插入位置整组展开。
   * 选中节点保持原来的相对顺序，避免逐个 sort 把顺序打散。
   */
  private sort(): void {
    const ghost = this.dragResizeHelper.getGhostEl();
    const probe = this.dragResizeHelper.getFlowProbeEl();
    if (!this.targetList.length || !ghost || !probe) return;

    const { srcIds, index, moved } = resolveGroupSortInsertion(ghost, this.targetList, probe);
    if (!moved || !srcIds.length) return;

    this.emit('sort', {
      src: srcIds[0],
      dist: srcIds[0],
      srcIds,
      index,
    });
  }

  /**
   * 拖拽完成后将更新的位置信息暴露给上层业务方，业务方可以接收事件进行保存
   * @param isResize 是否进行大小缩放
   */
  private update(isResize = false, parentEl: HTMLElement | null = null): void {
    if (this.targetList.length === 0) return;

    const doc = this.getRenderDocument();
    if (!doc) return;

    const data = this.targetList.map((targetItem) => {
      const rect = this.dragResizeHelper.getUpdatedElRect(targetItem, parentEl, doc);
      // 流式节点的位置来自文档顺序。缩放只记宽高，拖进容器也不写 left/top
      if (this.mode === Mode.SORTABLE) {
        return {
          el: targetItem,
          style: isResize ? { width: rect.width, height: rect.height } : {},
        };
      }
      return {
        el: targetItem,
        style: isResize ? rect : { left: rect.left, top: rect.top },
      };
    });
    this.emit('update', { data, parentEl });
  }
}
