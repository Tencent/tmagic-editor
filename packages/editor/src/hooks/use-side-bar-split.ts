import { computed } from 'vue';

import { Protocol } from '@editor/services/sdk-instance';
import type { SideBarSplitColumn } from '@editor/type';
import {
  DEFAULT_SPLIT_COLUMN_WIDTH,
  MIN_SPLIT_COLUMN_WIDTH,
  SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY,
} from '@editor/utils/const';

import { useServices } from './use-services';

/**
 * 侧栏面板「向右拆分」出来的列。
 * 状态放在 uiService（Sidebar 与 Framework 共用），持久化统一收在这里，避免两处各写一次 storage。
 */
export const useSideBarSplit = () => {
  const { uiService, storageService } = useServices();

  const columns = computed(() => uiService.get('sideBarSplitColumns'));

  // 拆分列总宽上限：容器宽度扣掉左栏 / 画布 / 右栏各自的最小宽度。
  // 超出就会把右栏（属性配置面板）挤出可视区域，要滚很远才看得到。
  const maxTotalWidth = computed(() => {
    const minLeft = uiService.get('hideSlideBar') ? 0 : uiService.get('minLeftColumnWidth');
    const minRight = uiService.get('hidePropsPanel') ? 0 : uiService.get('minRightColumnWidth');
    const available =
      (uiService.get('frameworkRect')?.width || 0) - minLeft - uiService.get('minCenterColumnWidth') - minRight;

    return Math.max(available, 0);
  });

  const totalWidth = computed(() => columns.value.reduce((total, column) => total + column.width, 0));

  // 剩余可分配宽度不足一列的最小宽度时不能再拆
  const remainWidth = computed(() => maxTotalWidth.value - totalWidth.value);

  const setColumns = (next: SideBarSplitColumn[]) => {
    uiService.set('sideBarSplitColumns', next);
    storageService.setItem(SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY, next, { protocol: Protocol.JSON });
  };

  const canSplit = (key: string) =>
    !columns.value.some((column) => column.key === key) && remainWidth.value >= MIN_SPLIT_COLUMN_WIDTH;

  const split = (key: string) => {
    if (!canSplit(key)) return;
    // 剩余空间不足默认宽度时按剩余空间给，避免新列一出现就把右栏挤出去
    setColumns([...columns.value, { key, width: Math.min(DEFAULT_SPLIT_COLUMN_WIDTH, remainWidth.value) }]);
  };

  const close = (key: string) => {
    setColumns(columns.value.filter((column) => column.key !== key));
  };

  return {
    columns,
    maxTotalWidth,
    totalWidth,
    remainWidth,
    canSplit,
    setColumns,
    split,
    close,
  };
};
