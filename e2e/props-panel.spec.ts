import { expect, test } from '@playwright/test';

import { closeStylePanel, layerNodes, openEditor, propItem, selectLayerNode, stageFrame } from './helpers';

test.describe('属性面板', () => {
  test('修改组件名称后图层同步更新', async ({ page }) => {
    const errors = await openEditor(page);

    await selectLayerNode(page, '按钮');
    await closeStylePanel(page);

    const nameInput = propItem(page, '组件名称').locator('input').first();
    await nameInput.fill('E2E按钮');
    await nameInput.press('Enter');

    await expect(layerNodes(page).filter({ hasText: 'E2E按钮' })).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('修改文本内容后画布同步更新', async ({ page }) => {
    const errors = await openEditor(page);

    await selectLayerNode(page, '文本');
    await closeStylePanel(page);

    await propItem(page, '文本').locator('.tmagic-data-source-input-text').first().click();
    const input = propItem(page, '文本').locator('input:visible').first();
    await input.fill('E2E文本内容');
    // 数据源输入框在失焦时提交
    await input.blur();

    await expect(stageFrame(page).locator('body')).toContainText('E2E文本内容');
    expect(errors).toEqual([]);
  });

  test('事件页签展示事件配置', async ({ page }) => {
    const errors = await openEditor(page);

    await selectLayerNode(page, '按钮');
    await page.locator('.m-editor-props-panel .el-tabs__item', { hasText: '事件' }).first().click();

    await expect(page.locator('.m-editor-props-panel').first()).toContainText('事件配置');
    await expect(page.locator('.m-editor-props-panel button', { hasText: '添加事件' })).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('显示条件页签展示条件组配置', async ({ page }) => {
    const errors = await openEditor(page);

    await selectLayerNode(page, '按钮');
    await page.locator('.m-editor-props-panel .el-tabs__item', { hasText: '显示条件' }).first().click();

    await expect(page.locator('.m-editor-props-panel').first()).toContainText('条件组配置');
    await expect(page.locator('.m-editor-props-panel button', { hasText: '新增条件组' })).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
