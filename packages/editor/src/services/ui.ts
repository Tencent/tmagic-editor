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

import { shallowReactive } from 'vue';
import type { Writable } from 'type-fest';

import { convertToNumber } from '@tmagic/utils';

import BaseService from '@editor/sdk/services/BaseService';
import { editorService } from '@editor/services/sdk-instance';
import type { AsyncHookPlugin, SideBarSplitColumn, StageRect, UiState } from '@editor/type';
import {
  DEFAULT_LEFT_COLUMN_WIDTH,
  DEFAULT_RIGHT_COLUMN_WIDTH,
  LEFT_COLUMN_WIDTH_STORAGE_KEY,
  MIN_CENTER_COLUMN_WIDTH,
  MIN_LEFT_COLUMN_WIDTH,
  MIN_RIGHT_COLUMN_WIDTH,
  RIGHT_COLUMN_WIDTH_STORAGE_KEY,
  SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY,
} from '@editor/utils/const';

import { Protocol, storageService } from './sdk-instance';

const state = shallowReactive<UiState>({
  uiSelectMode: false,
  showSrc: false,
  showStylePanel: true,
  zoom: 1,
  stageContainerRect: {
    width: 0,
    height: 0,
  },
  stageRect: {
    width: 375,
    height: 817,
  },
  // 先给 columnWidth 留占位，真正的 clamp 逻辑在 state 创建完成后
  // 用 state.minLeftColumnWidth / state.minRightColumnWidth 作为下限重新赋值 —
  // 这样以后从外部（比如 uiService.set('minLeftColumnWidth', ...)）动态改最小宽度，
  // 只改一处 state 字段即可，不用同步 MIN_* 常量。
  columnWidth: {
    left: 0,
    center: 0,
    right: 0,
  },
  minLeftColumnWidth: MIN_LEFT_COLUMN_WIDTH,
  minCenterColumnWidth: MIN_CENTER_COLUMN_WIDTH,
  minRightColumnWidth: MIN_RIGHT_COLUMN_WIDTH,
  showGuides: true,
  hasGuides: false,
  showRule: true,
  propsPanelSize: 'small',
  showAddPageButton: true,
  showPageListButton: true,
  hideSlideBar: false,
  hidePropsPanel: false,
  sideBarItems: [],
  sideBarActiveTabName: '',
  sideBarFloatBoxKeys: [],
  sideBarSplitColumns: [],
  navMenuRect: {
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  },
  centerColumnRect: {
    left: 0,
    width: 0,
  },
  frameworkRect: {
    width: 0,
    height: 0,
    left: 0,
    top: 0,
  },
});

// 左右两栏宽度延后初始化：
// - 优先取 storage 里用户上次拖到的值；storage 空时回落到 DEFAULT_*；
// - 再用 state.min*ColumnWidth 兜底，防止历史 storage 里存的是老版本或用户拖过头
//   留下的"比当前 min 还小"的数值。放到 state 之后写是因为初始化时无法在同一个
//   对象字面量里读到自己的其它字段。
state.columnWidth.left = Math.max(
  storageService.getItem(LEFT_COLUMN_WIDTH_STORAGE_KEY, { protocol: Protocol.NUMBER }) || DEFAULT_LEFT_COLUMN_WIDTH,
  state.minLeftColumnWidth,
);
state.columnWidth.right = Math.max(
  storageService.getItem(RIGHT_COLUMN_WIDTH_STORAGE_KEY, { protocol: Protocol.NUMBER }) || DEFAULT_RIGHT_COLUMN_WIDTH,
  state.minRightColumnWidth,
);

// 拆分列来自 storage，形状不可信，只在入口校验一次
const cachedSplitColumns = storageService.getItem(SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY, { protocol: Protocol.JSON });
state.sideBarSplitColumns = Array.isArray(cachedSplitColumns)
  ? cachedSplitColumns.filter(
      (column): column is SideBarSplitColumn =>
        typeof column?.key === 'string' && typeof column?.width === 'number' && column.width > 0,
    )
  : [];

const canUsePluginMethods = {
  async: ['zoom', 'calcZoom'] as const,
  sync: [] as const,
};

type AsyncMethodName = Writable<(typeof canUsePluginMethods)['async']>;

class Ui extends BaseService {
  constructor() {
    super(canUsePluginMethods.async.map((methodName) => ({ name: methodName, isAsync: true })));
  }

  public set<K extends keyof UiState, T extends UiState[K]>(name: K, value: T) {
    const mask = editorService.get('stage')?.mask;

    if (name === 'stageRect') {
      this.setStageRect(value as unknown as StageRect);
      return;
    }

    if (name === 'showGuides') {
      mask?.showGuides(value as unknown as boolean);
    }

    if (name === 'showRule') {
      mask?.showRule(value as unknown as boolean);
    }

    const preValue = state[name];

    state[name] = value;

    if (preValue !== value) {
      this.emit('state-change', name, value, preValue);
    }
  }

  public get<K extends keyof UiState>(name: K) {
    return state[name];
  }

  public async zoom(zoom: number) {
    this.set('zoom', (this.get('zoom') * 100 + zoom * 100) / 100);
    if (this.get('zoom') < 0.1) this.set('zoom', 0.1);
  }

  public async calcZoom() {
    const { stageRect, stageContainerRect } = state;
    const { height, width } = stageContainerRect;
    if (!width || !height) return 1;

    let stageWidth: number = convertToNumber(stageRect.width, width);
    let stageHeight: number = convertToNumber(stageRect.height, height);

    // 30为标尺的大小
    stageWidth = stageWidth + 30;
    stageHeight = stageHeight + 30;

    if (width > stageWidth && height > stageHeight) {
      return 1;
    }
    // 60/80是为了不要让画布太过去贴住四周（这样好看些）
    return Math.min((width - 60) / stageWidth || 1, (height - 80) / stageHeight || 1);
  }

  public resetState() {
    this.set('showSrc', false);
    this.set('uiSelectMode', false);
    this.set('zoom', 1);
    this.set('stageContainerRect', {
      width: 0,
      height: 0,
    });
  }

  public destroy() {
    this.resetState();
    this.removeAllListeners();
    this.removeAllPlugins();
  }

  public usePlugin(options: AsyncHookPlugin<AsyncMethodName, Ui>): void {
    super.usePlugin(options);
  }

  private async setStageRect(value: StageRect) {
    state.stageRect = {
      ...state.stageRect,
      ...value,
    };
    state.zoom = await this.calcZoom();
  }
}

export type UiService = Ui;

export default new Ui();
