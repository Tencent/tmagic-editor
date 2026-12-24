import type { Services } from '@editor/type';

/**
 * 侧边栏面板是否已离开 tab（浮动出来或向右拆分）。
 * 这类面板内容始终可见，编辑时不需要再切换侧边栏激活的 tab。
 */
export const isSideBarPanelOut = (uiService: Services['uiService'], key: string) =>
  Boolean(uiService.get('sideBarFloatBoxKeys')?.includes(key)) ||
  Boolean(uiService.get('sideBarSplitColumns')?.some((column) => column.key === key));
