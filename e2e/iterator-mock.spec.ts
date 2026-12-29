import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  buttonExact,
  closeStylePanel,
  floatBox,
  layerNodes,
  openEditor,
  openSidebarPanel,
  propItem,
  selectOption,
  stageFrame,
} from './helpers';

const DATA_SOURCE_TITLE = 'button';

const dialogItem = (page: Page, scope: Locator, label: string): Locator =>
  scope
    .locator('.el-form-item')
    .filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*${label}\\s*$`) }) })
    .first();

/** 配置迭代器容器绑定 button.array，并在容器内放一个绑定 itemData 文本的子组件 */
const setupIteratorWithText = async (page: Page) => {
  await openSidebarPanel(page, '组件');
  await page.locator('.component-item', { hasText: '迭代器容器' }).first().click();
  await expect(layerNodes(page).filter({ hasText: '迭代器容器' })).toHaveCount(1);
  await closeStylePanel(page);

  const iteratorDataItem = propItem(page, '数据源数据');
  await selectOption(page, iteratorDataItem, DATA_SOURCE_TITLE);

  // 勾选数据源后级联选择数组字段 array
  await iteratorDataItem.locator('.el-cascader').first().click();
  await page.locator('.el-cascader-panel:visible .el-cascader-node').filter({ hasText: 'array' }).first().click();
  await expect(iteratorDataItem.locator('.el-cascader input').first()).toHaveValue(/array/);

  // 当前选中的是迭代器容器，点击文本会作为子组件放进容器内
  await openSidebarPanel(page, '组件');
  await page.locator('.component-item', { hasText: '文本' }).first().click();
  await closeStylePanel(page);

  const textItem = propItem(page, '文本');
  await expect(textItem.locator('.tmagic-data-source-input-text')).toBeVisible();
  await textItem.locator('.tmagic-data-source-input-text').first().click();
  const input = textItem.locator('input:visible').first();
  await input.fill('item:${ds_b64c92b5.array.a}');
  await input.blur();
};

const openDataSourceMockTab = async (page: Page) => {
  await openSidebarPanel(page, '数据源');
  const panel = page.locator('.data-source-list-panel').first();
  await panel.locator('.tree-node-label').first().hover();
  await panel.locator('button.edit-icon').first().click();

  const box = floatBox(page, `编辑${DATA_SOURCE_TITLE}`);
  await expect(box).toBeVisible();
  await box.locator('.el-tabs__item', { hasText: 'mock数据' }).first().click();

  const mocks = box.locator('.m-editor-data-source-fields:visible').first();
  return { box, mocks };
};

const fillJsonEditor = async (page: Page, dialog: Locator, value: Record<string, any>) => {
  const editor = dialog.locator('.magic-code-editor .monaco-editor').first();
  await expect(editor).toBeVisible();
  await editor.locator('.view-lines').first().click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  const text = JSON.stringify(value);
  await page.keyboard.insertText(text);

  // 确保内容已写入 monaco，再用 Ctrl+S 显式保存，避免依赖失焦事件时序
  await expect(editor.locator('.view-lines')).toContainText(`"a":${value.array[0].a}`);
  await page.keyboard.press('Control+S');
};

const submitMockDialog = async (
  page: Page,
  dialog: Locator,
  box: Locator,
  name: string,
  value: Record<string, any>,
) => {
  await dialogItem(page, dialog, '名称').locator('input').first().fill(name);
  await fillJsonEditor(page, dialog, value);
  // 移出编辑器焦点，再提交内层 mock 表单
  await dialogItem(page, dialog, '描述').locator('input').first().click();
  await buttonExact(dialog, '确定').first().click();
  await expect(dialog).toHaveCount(0);

  // 内层 mock 只改了数据源表单的值，还要提交外层数据源配置才会写回编辑器与画布
  await buttonExact(box, '确定').first().click();
  await expect(box).toHaveCount(0);
};

test.describe('迭代器容器与数据源 mock', () => {
  test('配置迭代器容器与子组件后，画布按默认数据渲染迭代项', async ({ page }) => {
    const errors = await openEditor(page);

    await setupIteratorWithText(page);

    const items = stageFrame(page).locator('p', { hasText: /^item:/ });
    await expect(items).toHaveText(['item:1', 'item:2']);
    expect(errors).toEqual([]);
  });

  test('新增与更新数据源 mock 后，组件画布预览跟着更新', async ({ page }) => {
    const errors = await openEditor(page);

    await setupIteratorWithText(page);
    await expect(stageFrame(page).locator('p', { hasText: /^item:/ })).toHaveText(['item:1', 'item:2']);

    const { box, mocks } = await openDataSourceMockTab(page);
    await buttonExact(mocks, '添加').first().click();

    const addDialog = floatBox(page, '新增Mock');
    await expect(addDialog).toBeVisible();
    await submitMockDialog(page, addDialog, box, 'e2eMock', {
      text: '打开弹窗',
      array: [{ a: 101 }, { a: 202 }],
      object: { a: 1 },
    });

    await expect(stageFrame(page).locator('p', { hasText: /^item:/ })).toHaveText(['item:101', 'item:202']);

    // 再次编辑同一条 mock，验证 mock 更新后画布同步
    const reopened = await openDataSourceMockTab(page);
    await buttonExact(reopened.mocks, '编辑').first().click();

    const editDialog = floatBox(page, '编辑e2eMock');
    await expect(editDialog).toBeVisible();
    await submitMockDialog(page, editDialog, reopened.box, 'e2eMock', {
      text: '打开弹窗',
      array: [{ a: 303 }, { a: 404 }],
      object: { a: 1 },
    });

    await expect(stageFrame(page).locator('p', { hasText: /^item:/ })).toHaveText(['item:303', 'item:404']);
    expect(errors).toEqual([]);
  });
});
