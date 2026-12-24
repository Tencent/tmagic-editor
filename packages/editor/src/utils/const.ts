/** 当uiService.get('uiSelectMode')为true,点击组件（包括任何形式，组件树/画布）时触发的事件名 */
export const UI_SELECT_MODE_EVENT_NAME = 'ui-select';

export const LEFT_COLUMN_WIDTH_STORAGE_KEY = '$MagicEditorLeftColumnWidthData';
export const RIGHT_COLUMN_WIDTH_STORAGE_KEY = '$MagicEditorRightColumnWidthData';
export const PROPS_PANEL_WIDTH_STORAGE_KEY = '$MagicEditorPropsPanelWidthData';
export const PROPS_PANEL_FLOAT_STORAGE_KEY = '$MagicEditorPropsPanelFloatData';
export const PROPS_PANEL_FLOAT_BOX_STORAGE_KEY = '$MagicEditorPropsPanelFloatBoxData';
export const SIDE_BAR_FLOAT_BOX_STORAGE_KEY = '$MagicEditorSideBarFloatBoxData';
export const SIDE_BAR_SPLIT_COLUMNS_STORAGE_KEY = '$MagicEditorSideBarSplitColumnsData';

export const DEFAULT_LEFT_COLUMN_WIDTH = 345;
export const DEFAULT_RIGHT_COLUMN_WIDTH = 480;

/** 侧栏面板向右拆分出的列，默认宽度与左栏一致 */
export const DEFAULT_SPLIT_COLUMN_WIDTH = 345;
export const MIN_SPLIT_COLUMN_WIDTH = 240;

// 2026-06-11 设计稿修改，固定左侧栏存在时最小宽度为 345
export const MIN_LEFT_COLUMN_WIDTH = 345;
export const MIN_CENTER_COLUMN_WIDTH = 400;
export const MIN_RIGHT_COLUMN_WIDTH = 300;

/** 编辑器整体最小高度，浏览器窗口更矮时出纵向滚动条而不是把面板压扁 */
export const MIN_EDITOR_HEIGHT = 600;

export const H_GUIDE_LINE_STORAGE_KEY = '$MagicStageHorizontalGuidelinesData';
export const V_GUIDE_LINE_STORAGE_KEY = '$MagicStageVerticalGuidelinesData';
