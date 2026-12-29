import { expect, type Page, test } from '@playwright/test';

import { layerNodes, openEditor, openLayerPanel } from './helpers';

const pageItems = (page: Page) => page.locator('.m-editor-page-bar-item[data-page-id]');

test.describe('页面栏', () => {
  test('切换页面后画布与图层切换到目标页', async ({ page }) => {
    const errors = await openEditor(page);
    await openLayerPanel(page);

    await page.locator('.m-editor-page-bar-item', { hasText: 'page2' }).first().click();

    await expect(page.locator('.m-editor-page-bar-item.active')).toHaveText('page2');
    await expect(layerNodes(page).first()).toContainText('page2');
    expect(errors).toEqual([]);
  });

  test('新增页面后页面栏增加一项并激活新页面', async ({ page }) => {
    const errors = await openEditor(page);
    const before = await pageItems(page).count();

    await page.locator('#m-editor-page-bar-add-icon').hover();
    await page.locator('.data-source-list-panel-add-menu button', { hasText: '页面' }).first().click();

    await expect(pageItems(page)).toHaveCount(before + 1);

    await openLayerPanel(page);
    await expect(layerNodes(page).first()).toContainText('page_2');
    expect(errors).toEqual([]);
  });
});
