import { expect, test } from '@playwright/test';

import { EDITOR_PATH } from './helpers';

test.describe('其他 playground', () => {
  test('Form Playground 渲染表单', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));

    await page.goto(`${EDITOR_PATH}#/form`);

    await expect(page.locator('body')).toContainText('提交');
    await expect(page.locator('.el-form-item')).not.toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Form Editor Playground 渲染表单编辑器', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));

    await page.goto(`${EDITOR_PATH}#/form-editor`);

    await expect(page.locator('.m-editor')).toBeVisible();
    await expect(page.locator('.component-item')).not.toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Table Playground 渲染表格', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));

    await page.goto(`${EDITOR_PATH}#/table`);

    await expect(page.locator('.el-table')).not.toHaveCount(0);
    await expect(page.locator('body')).toContainText('Total 100');
    expect(errors).toEqual([]);
  });
});
