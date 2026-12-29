import { expect, type Page, test } from '@playwright/test';

import { layerNodes, openEditor, selectLayerNode } from './helpers';

const scaleText = (page: Page) => page.locator('.menu-center .menu-item.text').first();

test.describe('工具栏', () => {
  test('删除节点后撤销与重做可恢复', async ({ page }) => {
    const errors = await openEditor(page);

    await selectLayerNode(page, '按钮');
    const before = await layerNodes(page).count();

    await page.locator('.menu-item.button.delete').first().click();
    await expect(layerNodes(page)).toHaveCount(before - 1);

    await page.locator('.menu-item.button.undo').first().click();
    await expect(layerNodes(page)).toHaveCount(before);

    await page.locator('.menu-item.button.redo').first().click();
    await expect(layerNodes(page)).toHaveCount(before - 1);

    expect(errors).toEqual([]);
  });

  test('保存后提示保存成功', async ({ page }) => {
    const errors = await openEditor(page);

    await page.locator('button', { hasText: '保存' }).first().click();

    await expect(page.locator('.el-message', { hasText: '保存成功' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('缩放与还原', async ({ page }) => {
    const errors = await openEditor(page);

    await expect(scaleText(page)).toHaveText('100%');

    await page.locator('.menu-item.button.zoom-in').first().click();
    await expect(scaleText(page)).toHaveText('110%');

    await page.locator('.menu-item.button.zoom-out').first().click();
    await expect(scaleText(page)).toHaveText('100%');

    await page.locator('.menu-item.button.zoom-in').first().click();
    await page.locator('.menu-item.button.scale-to-original').first().click();
    await expect(scaleText(page)).toHaveText('100%');

    expect(errors).toEqual([]);
  });

  test('历史记录面板展示初始状态', async ({ page }) => {
    const errors = await openEditor(page);

    await page.locator('.menu-item.component.history-list').first().click();

    const history = page.locator('.m-editor-history-list');
    await expect(history).toBeVisible();
    await expect(history).toContainText('未修改的初始状态');
    await expect(history.locator('.m-editor-history-list-item')).toHaveCount(1);

    expect(errors).toEqual([]);
  });

  test('切换设备后画布宽度变化', async ({ page }) => {
    const errors = await openEditor(page);

    const stage = page.locator('.m-editor-stage-container').first();
    const phoneWidth = (await stage.boundingBox())?.width ?? 0;
    expect(phoneWidth).toBeGreaterThan(0);

    await page.locator('.el-radio-button', { hasText: 'PC' }).first().click();
    await expect.poll(async () => (await stage.boundingBox())?.width ?? 0).toBeGreaterThan(phoneWidth);

    expect(errors).toEqual([]);
  });
});
