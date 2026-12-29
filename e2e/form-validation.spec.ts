import { expect, test } from '@playwright/test';

import {
  buttonExact,
  closeStylePanel,
  EDITOR_PATH,
  eventSelectScope,
  floatBox,
  openEditor,
  openPropsTab,
  openSidebarPanel,
  propItemExact,
  selectNode,
  selectOption,
} from './helpers';

test.describe('表单验证', () => {
  test('代码块新增：名称必填，校验通过后才创建', async ({ page }) => {
    const errors = await openEditor(page);

    await openSidebarPanel(page, '代码编辑');
    const sidebar = page.locator('.m-editor-sidebar');
    await sidebar.locator('button:visible', { hasText: '新增' }).first().click();

    const box = floatBox(page, '新增代码');
    await expect(box).toBeVisible();

    await box.locator('button', { hasText: '确定' }).first().click();
    await expect(box.locator('.el-form-item__error', { hasText: '请输入名称' })).toBeVisible();
    await expect(box).toBeVisible();

    await box.locator('input:not([disabled]):visible').first().fill('e2eCode');
    await box.locator('button', { hasText: '确定' }).first().click();

    await expect(box).toHaveCount(0);
    await expect(sidebar).toContainText('e2eCode');
    expect(errors).toEqual([]);
  });

  test('事件配置：联动类型必填', async ({ page }) => {
    const errors = await openEditor(page);
    await selectNode(page, '按钮');
    await closeStylePanel(page);
    await openPropsTab(page, '事件');

    const scope = eventSelectScope(page);
    const eventTypeItem = scope
      .locator('.el-form-item')
      .filter({ has: page.locator('.el-form-item__label', { hasText: '事件类型' }) })
      .first();
    await selectOption(page, eventTypeItem, '点击');

    const linkTypeItem = scope
      .locator('.el-form-item')
      .filter({ has: page.locator('.el-form-item__label', { hasText: '联动类型' }) })
      .first();
    await expect(linkTypeItem.locator('.el-form-item__error')).toHaveCount(0);

    // 展开联动类型下拉会触发该字段校验
    await linkTypeItem.locator('.el-select').first().click();
    await expect(linkTypeItem.locator('.el-form-item__error', { hasText: '联动类型不能为空' })).toBeVisible();

    // 初始化校验失败只展示错误，不能抛成 unhandled rejection
    expect(errors).toEqual([]);
  });

  test('显示条件：字段与条件必填', async ({ page }) => {
    const errors = await openEditor(page);
    await selectNode(page, '按钮');
    await closeStylePanel(page);
    await openPropsTab(page, '显示条件');

    await buttonExact(page, '新增条件组').first().click();
    await buttonExact(page, '新增条件').first().click();

    await expect(propItemExact(page, '字段').locator('.el-form-item__error', { hasText: '请选择字段' })).toBeVisible();
    await expect(propItemExact(page, '条件').locator('.el-form-item__error', { hasText: '请选择条件' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('数据源字段弹框：字段名称与展示名称必填', async ({ page }) => {
    const errors = await openEditor(page);

    await openSidebarPanel(page, '数据源');
    const panel = page.locator('.data-source-list-panel').first();
    await panel.locator('button:visible', { hasText: '新增' }).first().hover();
    await page.locator('.data-source-list-panel-add-menu button', { hasText: '基础' }).first().click();

    const box = floatBox(page, '新增基础');
    await expect(box).toBeVisible();

    await buttonExact(box.locator('.m-editor-data-source-fields').first(), '添加').first().click();

    const dialog = floatBox(page, '新增属性');
    await expect(dialog).toBeVisible();

    await buttonExact(dialog, '确定').first().click();

    await expect(dialog.locator('.el-form-item__error', { hasText: '请输入字段名称' })).toBeVisible();
    await expect(dialog.locator('.el-form-item__error', { hasText: '请输入展示名称' })).toBeVisible();
    await expect(dialog).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Form Playground：必填项未填时拦截提交', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));

    await page.goto(`${EDITOR_PATH}#/form`);
    const mainForm = page.locator('.form-content .m-form').first();
    const textItem = mainForm
      .locator('.el-form-item')
      .filter({ has: page.locator('.el-form-item__label', { hasText: '文本' }) })
      .first();
    const input = textItem.locator('input').first();

    await input.fill('');
    await input.blur();
    await expect(textItem.locator('.el-form-item__error', { hasText: '请输入活动名称' })).toBeVisible();

    await page.locator('button', { hasText: '提交' }).first().click();
    await expect(page.locator('.el-message', { hasText: '请输入活动名称' })).toBeVisible();
    await expect(page.locator('.el-dialog:visible')).toHaveCount(0);

    await input.fill('E2E 文本');
    await input.blur();
    await page.locator('button', { hasText: '提交' }).first().click();
    await expect(page.locator('.el-dialog:visible .el-dialog__title', { hasText: 'result' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
