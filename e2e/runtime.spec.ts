import { expect, type Page, test } from '@playwright/test';

import {
  buttonExact,
  closeStylePanel,
  openEditor,
  openPropsTab,
  propItemExact,
  selectNode,
  selectOption,
} from './helpers';

const openPreview = async (page: Page) => {
  await page.locator('button', { hasText: '预览' }).first().click();

  const viewer = page.locator('.pre-viewer');
  await expect(viewer).toBeVisible();

  const frame = page.frameLocator('.pre-viewer iframe');
  await expect(frame.locator('body')).toContainText('打开弹窗');

  return { viewer, frame };
};

test.describe('runtime 预览', () => {
  test('预览弹窗加载 runtime 页面', async ({ page }) => {
    const errors = await openEditor(page);

    const { viewer } = await openPreview(page);

    await expect(viewer.locator('iframe')).toHaveAttribute('src', /localPreview=1/);
    expect(errors).toEqual([]);
  });

  test('点击按钮触发弹窗事件', async ({ page }) => {
    const errors = await openEditor(page);

    const { frame } = await openPreview(page);
    await frame.getByText('打开弹窗').first().click();

    await expect(frame.locator('.magic-ui-overlay')).toContainText('关闭弹窗');
    expect(errors).toEqual([]);
  });

  test('点击按钮跳转页面', async ({ page }) => {
    const errors = await openEditor(page);

    const { frame } = await openPreview(page);
    await frame.getByText('前往page2').first().click();

    await expect(frame.locator('body')).toContainText('返回');
    expect(errors).toEqual([]);
  });

  test('数据源变化后 runtime 渲染同步更新', async ({ page }) => {
    const errors = await openEditor(page);

    const { frame } = await openPreview(page);
    const button = frame.locator('[data-tmagic-id="button_430"]');
    await expect(button).toHaveText('打开弹窗');

    // code_batch_update 里用 dataSourceManager.batch 连续改 text / array / object
    await frame.locator('[data-tmagic-id="button_batch_update"]').click();

    await expect(button).toHaveText('逐次更新');
    expect(errors).toEqual([]);
  });

  test('数据源变化触发显示条件，runtime 按条件隐藏组件', async ({ page }) => {
    const errors = await openEditor(page);

    // 给「前往page2」配置：button.text 等于「逐次更新」时隐藏
    await selectNode(page, 'button_1cb163ad');
    await closeStylePanel(page);
    await openPropsTab(page, '显示条件');
    await selectOption(page, propItemExact(page, '条件成立时'), '隐藏');

    await buttonExact(page, '新增条件组').first().click();
    await buttonExact(page, '新增条件').first().click();

    const fieldItem = propItemExact(page, '字段');
    await fieldItem.locator('.el-cascader').first().click();
    await page.locator('.el-cascader-panel:visible .el-cascader-node', { hasText: 'button' }).first().click();
    await page.locator('.el-cascader-panel:visible .el-cascader-node', { hasText: '按钮文案' }).first().click();
    await selectOption(page, propItemExact(page, '条件'), '等于');

    const valueInput = propItemExact(page, '值').locator('input.el-input__inner:visible').last();
    await valueInput.fill('逐次更新');
    await valueInput.blur();

    // 保存后预览弹窗才从 localStorage 里读到带条件与条件依赖的 DSL
    await page.locator('button', { hasText: '保存' }).first().click();
    await expect(page.locator('.el-message', { hasText: '保存成功' })).toBeVisible();

    const { frame } = await openPreview(page);
    const page2Button = frame.locator('[data-tmagic-id="button_1cb163ad"]');
    await expect(page2Button).toBeVisible();

    await frame.locator('[data-tmagic-id="button_batch_update"]').click();

    await expect(frame.locator('[data-tmagic-id="button_430"]')).toHaveText('逐次更新');
    await expect(page2Button).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
