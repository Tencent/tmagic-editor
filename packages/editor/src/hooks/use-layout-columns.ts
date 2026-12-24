import { computed } from 'vue';

import { Protocol } from '@editor/services/sdk-instance';
import type { GetColumnWidth, ResetColumnTarget } from '@editor/type';
import {
  DEFAULT_LEFT_COLUMN_WIDTH,
  DEFAULT_RIGHT_COLUMN_WIDTH,
  DEFAULT_SPLIT_COLUMN_WIDTH,
  LEFT_COLUMN_WIDTH_STORAGE_KEY,
  RIGHT_COLUMN_WIDTH_STORAGE_KEY,
} from '@editor/utils/const';

import { useServices } from './use-services';
import { useSideBarSplit } from './use-side-bar-split';

/**
 * 编辑器列布局的尺寸模型与持久化：左栏 / 拆分列 / 画布 / 右栏。
 * 拖拽产生的左右栏宽度持久化只在这里写，避免多处各写一次。
 *
 * 可见性由标志位（hideSlideBar / hidePropsPanel）表达，columnWidth 只存尺寸：
 * 隐藏列在 SplitView 侧以 0 参与布局计算，但写回时保留原宽度，重新展示不需要从 storage 恢复。
 */
export const useLayoutColumns = ({ hideSidebar }: { hideSidebar?: () => boolean } = {}) => {
  const { uiService, storageService } = useServices();

  const columnWidth = computed(() => uiService.get('columnWidth'));
  const minLeftColumnWidth = computed(() => uiService.get('minLeftColumnWidth'));
  const minCenterColumnWidth = computed(() => uiService.get('minCenterColumnWidth'));
  const minRightColumnWidth = computed(() => uiService.get('minRightColumnWidth'));

  const hideLeftColumn = computed(() => hideSidebar?.() === true || uiService.get('hideSlideBar'));
  const hideRightColumn = computed(() => uiService.get('hidePropsPanel'));

  const { columns: splitColumns, setColumns } = useSideBarSplit();
  // 侧栏整体隐藏时拆分列也没有宿主，不渲染
  const splits = computed(() => (hideSidebar?.() === true ? [] : splitColumns.value));

  const columnWidthChange = (columnW: GetColumnWidth) => {
    const next = {
      ...columnW,
      // 隐藏列以 0 参与 SplitView 的布局计算，写回时保留原宽度，否则重新展示时宽度丢失
      left: hideLeftColumn.value ? columnWidth.value.left : columnW.left,
      right: hideRightColumn.value ? columnWidth.value.right : columnW.right,
    };

    if (!hideLeftColumn.value) {
      storageService.setItem(LEFT_COLUMN_WIDTH_STORAGE_KEY, next.left, { protocol: Protocol.NUMBER });
    }
    if (!hideRightColumn.value) {
      storageService.setItem(RIGHT_COLUMN_WIDTH_STORAGE_KEY, next.right, { protocol: Protocol.NUMBER });
    }

    uiService.set('columnWidth', next);
  };

  // 双击分隔条：把对应列恢复成默认宽度，中间列由 SplitView 按新宽度重算
  const resetColumn = (target: ResetColumnTarget) => {
    if (target === 'left') {
      columnWidthChange({ ...columnWidth.value, left: DEFAULT_LEFT_COLUMN_WIDTH });
      return;
    }

    if (target === 'right') {
      columnWidthChange({ ...columnWidth.value, right: DEFAULT_RIGHT_COLUMN_WIDTH });
      return;
    }

    setColumns(
      splitColumns.value.map((column) =>
        column.key === target.splitKey ? { ...column, width: DEFAULT_SPLIT_COLUMN_WIDTH } : column,
      ),
    );
  };

  return {
    columnWidth,
    minLeftColumnWidth,
    minCenterColumnWidth,
    minRightColumnWidth,
    hideLeftColumn,
    hideRightColumn,
    splits,
    setColumns,
    columnWidthChange,
    resetColumn,
  };
};
