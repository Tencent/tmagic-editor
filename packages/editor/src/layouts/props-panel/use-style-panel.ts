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
      // 右栏已收起（属性面板浮动）时不做样式面板宽度计算，避免把 right 减成负数
      if (uiService.get('columnWidth').right > 0 && uiService.get('columnWidth').right < propsPanelWidth.value) {
        toggleStylePanel(false);
      }
    },
  );

  const toggleStylePanel = (showStylePanel: boolean) => {
    // 右栏隐藏时保留样式面板开关状态，也不改动 columnWidth / 宽度缓存
    if (uiService.get('columnWidth').right <= 0) return;

    uiService.set('showStylePanel', showStylePanel);
    storageService.setItem(showStylePanelStorageKey, showStylePanel, { protocol: Protocol.BOOLEAN });

    const columnWidth = {
      ...uiService.get('columnWidth'),
    };

    if (showStylePanel) {
      columnWidth.right += propsPanelWidth.value;
      columnWidth.center -= propsPanelWidth.value;
    } else {
      columnWidth.right -= propsPanelWidth.value;
      columnWidth.center += propsPanelWidth.value;
    }

    if (columnWidth.center < 0) {
      const minCenterColumnWidth = uiService.get('minCenterColumnWidth');
      columnWidth.right = columnWidth.right + columnWidth.center - minCenterColumnWidth;
      columnWidth.center = minCenterColumnWidth;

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
