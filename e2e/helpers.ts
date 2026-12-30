import { expect, type Locator, type Page } from '@playwright/test';

export const EDITOR_PATH = '/tmagic-editor/playground/';

/**
 * 打开编辑器并等待组件列表与图层面板就绪，返回页面运行期错误
 */
export const openEditor = async (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.goto(EDITOR_PATH);
  await expect(page.locator('.component-item').first()).toBeVisible();
  await expect(page.locator('.m-editor-layer-node-content').first()).toBeAttached();

  return errors;
};

export const openLayerPanel = async (page: Page) => {
  await page.locator('.m-editor-sidebar-header-item', { hasText: '已选组件' }).first().click();
  await expect(page.locator('.m-editor-layer-node-content').first()).toBeVisible();
};

export const layerNodes = (page: Page): Locator => page.locator('.m-editor-layer-node-content');

export const nodeId = (label: string) => label.match(/\(([^)]+)\)/)?.[1] ?? '';

export const selectLayerNode = async (page: Page, text: string) => {
  await openLayerPanel(page);
  const node = layerNodes(page).filter({ hasText: text }).first();
  await node.click();
  return node;
};

/** 选中图层节点并返回其 id */
export const selectNode = async (page: Page, text: string) => {
  const node = await selectLayerNode(page, text);
  return nodeId((await node.textContent()) ?? '');
};

export const stageFrame = (page: Page) => page.frameLocator('.m-editor-stage iframe');

/**
 * 样式面板会挤压属性面板，选中节点后先关掉它，属性表单才可编辑
 */
export const closeStylePanel = async (page: Page) => {
  const close = page.locator('.m-editor-props-style-panel-title button').first();
  if (await close.count()) {
    await close.click();
    await expect(page.locator('.m-editor-props-style-panel')).toHaveCount(0);
  }
};

export const propItem = (page: Page, label: string): Locator =>
  page
    .locator('.m-editor-props-property-panel .el-form-item')
    .filter({ has: page.locator('.el-form-item__label', { hasText: label }) })
    .first();

/** 按标签精确匹配表单项，避免「条件」命中「条件成立时」 */
export const propItemExact = (page: Page, label: string): Locator =>
  page
    .locator('.m-editor-props-property-panel .el-form-item')
    .filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*${label}\\s*$`) }) })
    .first();

export const styleItem = (page: Page, label: string): Locator =>
  page
    .locator('.m-editor-props-style-panel .el-form-item')
    .filter({ has: page.locator('.el-form-item__label', { hasText: label }) })
    .first();

export const openPropsTab = async (page: Page, tab: string) => {
  await page.locator('.m-editor-props-property-panel .el-tabs__item', { hasText: tab }).first().click();
};

export const eventSelectScope = (page: Page): Locator =>
  page.locator('.m-editor-props-property-panel .m-fields-event-select').first();

export const stageNode = (page: Page, id: string): Locator =>
  stageFrame(page).locator(`[data-tmagic-id="${id}"]`).first();

export const floatBox = (page: Page, title: string): Locator =>
  page
    .locator('.m-editor-float-box')
    .filter({ has: page.locator('.m-editor-float-box-title', { hasText: title }) })
    .first();

export const openSidebarPanel = async (page: Page, title: string) => {
  await page.locator('.m-editor-sidebar-header-item', { hasText: title }).first().click();
};

/** 按可访问名精确匹配按钮，避免「添加」命中「快速添加」、「新增条件」命中「新增条件组」 */
export const buttonExact = (scope: Page | Locator, name: string): Locator =>
  scope.getByRole('button', { name, exact: true });

/** 窄屏下原按钮仍在 DOM 中，工具栏把可点击的副本移到了更多菜单。 */
export const clickToolbarAction = async (page: Page, name: '保存' | '预览') => {
  const toolbar = page.locator('.m-editor-nav-menu-column.menu-right');
  const action = buttonExact(toolbar.or(page.locator('.m-editor-nav-menu-overflow-list')), name);
  if (!(await action.isVisible())) {
    await toolbar.locator('.m-editor-nav-menu-more').click();
  }
  await action.click();
};

export const selectOption = async (page: Page, item: Locator, option: string) => {
  await item.locator('.el-select').first().click();
  // 页面上同时存在多个已渲染但未展开的下拉，必须只取当前展开的那个
  await page.locator('.el-select__popper:visible .el-select-dropdown__item', { hasText: option }).first().click();
};
