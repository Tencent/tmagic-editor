import { computed, type Ref, watch } from 'vue';

import { Protocol } from '@editor/services/sdk-instance';
import { Services } from '@editor/type';
import { RIGHT_COLUMN_WIDTH_STORAGE_KEY } from '@editor/utils/const';

export const useStylePanel = (
  { uiService, storageService }: Pick<Services, 'uiService' | 'storageService'>,
  propsPanelWidth: Ref<number>,
) => {
  const showStylePanelStorageKey = 'props-panel-show-style-panel';
  const showStylePanelStorageValue = storageService.getItem(showStylePanelStorageKey, {
    protocol: Protocol.BOOLEAN,
  });

  if (typeof showStylePanelStorageValue === 'boolean') {
    uiService.set('showStylePanel', showStylePanelStorageValue);
  }

  const showStylePanel = computed(() => showStylePanelToggleButton.value && (uiService.get('showStylePanel') ?? true));

  const showStylePanelToggleButton = computed(() => uiService.get('frameworkRect').width >= 1280);

  watch(
    () => uiService.get('frameworkRect').width,
    () => {
      // 右栏隐藏（属性面板浮动）时不做样式面板宽度计算
      if (!uiService.get('hidePropsPanel') && uiService.get('columnWidth').right < propsPanelWidth.value) {
        toggleStylePanel(false);
      }
    },
  );

  // 收起时实际从右栏借走的宽度，展开时按该宽度归还；否则被最小宽度截断后反复开关会让右栏越变越宽
  let hiddenBorrow: number | null = null;

  const toggleStylePanel = (showStylePanel: boolean) => {
    // 右栏隐藏时保留样式面板开关状态，也不改动 columnWidth / 宽度缓存
    if (uiService.get('hidePropsPanel')) return;

    uiService.set('showStylePanel', showStylePanel);
    storageService.setItem(showStylePanelStorageKey, showStylePanel, { protocol: Protocol.BOOLEAN });

    const columnWidth = {
      ...uiService.get('columnWidth'),
    };
    const minCenterColumnWidth = uiService.get('minCenterColumnWidth');
    const minRightColumnWidth = uiService.get('minRightColumnWidth');

    if (showStylePanel) {
      const borrow = hiddenBorrow ?? propsPanelWidth.value;
      hiddenBorrow = null;
      columnWidth.right += borrow;
      columnWidth.center -= borrow;
    } else {
      // 右栏不低于自身最小宽度，借不到的部分不再压缩右栏
      const borrow = Math.min(propsPanelWidth.value, Math.max(columnWidth.right - minRightColumnWidth, 0));
      if (borrow > 0 || hiddenBorrow === null) {
        hiddenBorrow = borrow;
      }
      columnWidth.right -= borrow;
      columnWidth.center += borrow;
    }

    if (columnWidth.center < minCenterColumnWidth) {
      // 画布不足最小宽度时向右栏借，右栏不低于自身最小宽度；借不到的部分不再压缩任何列，
      // 总宽超出容器由根节点 min-width 兜底（与 SplitView 一致），
      // 否则会算出负宽度写进 columnWidth 并持久化，右栏随之塌成 0 宽
      const diff = minCenterColumnWidth - columnWidth.center;
      columnWidth.center = minCenterColumnWidth;
      columnWidth.right -= Math.min(diff, Math.max(columnWidth.right - minRightColumnWidth, 0));

      propsPanelWidth.value = columnWidth.right / 2;
    }

    storageService.setItem(RIGHT_COLUMN_WIDTH_STORAGE_KEY, columnWidth.right, { protocol: Protocol.NUMBER });
    uiService.set('columnWidth', columnWidth);
  };

  return {
    showStylePanel,
    showStylePanelToggleButton,
    toggleStylePanel,
  };
};
