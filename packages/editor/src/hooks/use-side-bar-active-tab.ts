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

import { computed, type ComputedRef, watch } from 'vue';

import type { SideBarSplitColumn, SideComponent } from '@editor/type';

import { useServices } from './use-services';

export interface UseSideBarActiveTabOptions {
  sideBarItems: ComputedRef<SideComponent[]>;
  showingBoxKeys: ComputedRef<string[]>;
  splitColumns: ComputedRef<SideBarSplitColumn[]>;
  canSplit: (key: string) => boolean;
  closeSplit: (key: string) => void;
}

/**
 * 侧栏激活 tab 与面板出栏（浮动 / 拆分）后的回落策略。
 */
export const useSideBarActiveTab = ({
  sideBarItems,
  showingBoxKeys,
  splitColumns,
  canSplit,
  closeSplit,
}: UseSideBarActiveTabOptions) => {
  const { uiService } = useServices();

  const activeTabName = computed<string>({
    get: () => uiService.get('sideBarActiveTabName'),
    set: (value) => uiService.set('sideBarActiveTabName', value),
  });

  const splitKeys = computed(() => splitColumns.value.map((column) => column.key));
  const isSplit = (key: string) => splitKeys.value.includes(key);

  // 离开侧栏的面板 = 浮窗 + 拆分列
  const outKeys = computed(() => [...showingBoxKeys.value, ...splitKeys.value]);

  // tab 只剩一项且没有拆分列可退回时，拆分会把它自己退回 tab，等于没拆；
  // 剩余空间不足一列最小宽度时再拆会把右栏挤出可视区域
  const isSplitDisabled = (key: string) =>
    (sideBarItems.value.filter((sideBarItem) => !outKeys.value.includes(sideBarItem.$key)).length <= 1 &&
      splitColumns.value.length === 0) ||
    !canSplit(key);

  watch(
    outKeys,
    (keys, prevKeys) => {
      const nextSlideBarItem = sideBarItems.value.find((sideBarItem) => !keys.includes(sideBarItem.$key));

      // 所有 tab 都离开侧栏时不能让左栏空着，也不能依赖 activeTabName 是否命中被拖出的 tab
      if (!nextSlideBarItem) {
        // 侧栏始终要留一块面板，全部离开时退回一列；没有可退的列才隐藏左栏
        const newSplitIndex = splitColumns.value.findIndex((column) => !prevKeys?.includes(column.key));

        let fallbackSplit: SideBarSplitColumn | undefined;
        if (showingBoxKeys.value.some((key) => !prevKeys?.includes(key))) {
          // 浮动导致全部离开：退回最近拆分的那一列
          fallbackSplit = splitColumns.value[splitColumns.value.length - 1];
        } else if (newSplitIndex > 0) {
          // 拆分导致全部离开：新拆分列追加在末尾，它前面那一列就是离它最近的原有拆分
          fallbackSplit = splitColumns.value[newSplitIndex - 1];
        } else if (newSplitIndex === 0) {
          // 拆分前没有任何拆分列，无原有拆分可退，只能把刚拆出的那一列退回 tab
          [fallbackSplit] = splitColumns.value;
        }

        if (fallbackSplit) {
          closeSplit(fallbackSplit.key);
          return;
        }

        activeTabName.value = '';
        uiService.set('hideSlideBar', true);
        return;
      }

      uiService.set('hideSlideBar', false);

      // 关闭浮窗/拆分列后内容回到侧栏，需选中对应项，否则该内容的 v-show 不成立
      const dockedKey = prevKeys?.find((key) => !keys.includes(key));
      const dockedItem = sideBarItems.value.find((sideBarItem) => sideBarItem.$key === dockedKey);
      if (dockedItem) {
        activeTabName.value = dockedItem.text || dockedItem.$key;
        return;
      }

      const isActiveTabShow = keys.some(
        (key) => activeTabName.value === sideBarItems.value.find((v) => v.$key === key)?.text,
      );
      if (!isActiveTabShow && activeTabName.value) return;
      activeTabName.value = nextSlideBarItem.text || nextSlideBarItem.$key;
    },
    { immediate: true },
  );

  return {
    activeTabName,
    outKeys,
    isSplit,
    isSplitDisabled,
  };
};
