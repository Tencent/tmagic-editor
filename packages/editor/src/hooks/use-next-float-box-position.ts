import { type Ref, ref } from 'vue';

import type { Services } from '@editor/type';

export const useNextFloatBoxPosition = (uiService: Services['uiService'], parent?: Ref<HTMLDivElement | null>) => {
  const boxPosition = ref({
    left: 0,
    top: 0,
  });

  const calcBoxPosition = () => {
    const columnWidth = uiService.get('columnWidth');
    const navMenuRect = uiService.get('navMenuRect');
    // 左栏隐藏时宽度不归零，浮窗应贴着编辑器左边缘而不是留出左栏空位
    const leftColumnWidth = uiService.get('hideSlideBar') ? 0 : (columnWidth.left ?? 0);
    let left = (uiService.get('frameworkRect')?.left || 0) + leftColumnWidth;
    if (parent?.value) {
      const rect = parent.value.getBoundingClientRect();
      // 父浮窗可能位于未激活的 sidebar tab（display: none）中，此时 rect 全为 0；
      // 不能用它定位，回退到按侧栏宽度计算，避免浮窗被定位到最左侧
      if (rect.width > 0) {
        left = rect.left + rect.width;
      }
    }
    boxPosition.value = {
      left,
      top: navMenuRect.top + navMenuRect.height,
    };
  };

  return {
    boxPosition,
    calcBoxPosition,
  };
};
