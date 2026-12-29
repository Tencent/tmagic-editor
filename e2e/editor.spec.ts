import { expect, test } from '@playwright/test';

import { layerNodes, nodeId, openEditor, openLayerPanel, selectLayerNode, stageFrame } from './helpers';

test.describe('编辑器关键旅程', () => {
  test('加载编辑器并渲染 runtime 画布', async ({ page }) => {
    const errors = await openEditor(page);

    await expect(page).toHaveTitle('Magic Editor Playground');
    await expect(page.locator('.component-item')).not.toHaveCount(0);

    await expect(stageFrame(page).locator('body')).toContainText('Tmagic editor');

    expect(errors).toEqual([]);
  });

  test('点击组件列表追加组件，图层与画布同步更新', async ({ page }) => {
    const errors = await openEditor(page);
    const before = await layerNodes(page).count();

    // 组件列表在默认的「组件」面板里，先追加再切到图层面板断言
    await page.locator('.component-item', { hasText: '文本' }).first().click();
    await openLayerPanel(page);

    await expect(layerNodes(page)).toHaveCount(before + 1);
    const added = (await layerNodes(page).allTextContents()).at(-1) ?? '';
    expect(added).toContain('文本');
    expect(nodeId(added)).not.toBe('');

    await expect(stageFrame(page).locator('body')).toContainText('请输入文本内容');

    expect(errors).toEqual([]);
  });

  test('选中图层节点后属性面板联动', async ({ page }) => {
    const errors = await openEditor(page);

    const node = await selectLayerNode(page, '按钮');
    const id = nodeId((await node.textContent()) ?? '');
    expect(id).not.toBe('');

    await expect(page.locator('.m-editor-props-panel').first()).toContainText(id);
    expect(errors).toEqual([]);
  });
});
