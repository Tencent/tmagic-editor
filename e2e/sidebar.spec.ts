import { expect, type Locator, type Page, test } from '@playwright/test';

import { floatBox, openEditor, openSidebarPanel } from './helpers';

/** 依赖是异步收集的：展开默认代码块后等依赖子节点出现，确认绑定关系已写回再操作 */
const waitForDepsReady = async (page: Page, sidebar: Locator) => {
  const row = sidebar.locator('.m-editor-tree-node', { hasText: 'getData' }).first();
  await row.locator('.expand-icon').first().click();
  await expect(row.locator('.m-editor-tree-node-children .m-editor-tree-node')).not.toHaveCount(0);
};

test.describe('侧边栏面板', () => {
  test('新增代码块后出现在代码列表', async ({ page }) => {
    const errors = await openEditor(page);

    await openSidebarPanel(page, '代码编辑');
    const sidebar = page.locator('.m-editor-sidebar');
    await expect(sidebar).toContainText('getData');

    await sidebar.locator('button:visible', { hasText: '新增' }).first().click();

    const box = page
      .locator('.m-editor-float-box')
      .filter({ has: page.locator('.m-editor-float-box-title', { hasText: '新增代码' }) })
      .first();
    await expect(box).toBeVisible();

    const inputs = box.locator('input:not([disabled]):visible');
    await inputs.nth(0).fill('e2eCode');
    await inputs.nth(1).fill('e2e 代码块');
    await box.locator('button', { hasText: '确定' }).first().click();

    await expect(sidebar).toContainText('e2eCode');
    expect(errors).toEqual([]);
  });

  test('新增基础数据源后出现在数据源列表', async ({ page }) => {
    const errors = await openEditor(page);

    await openSidebarPanel(page, '数据源');
    const panel = page.locator('.data-source-list-panel').first();
    await expect(panel).toContainText('button');

    await panel.locator('button:visible', { hasText: '新增' }).first().hover();
    await page.locator('.data-source-list-panel-add-menu button', { hasText: '基础' }).first().click();

    const box = page
      .locator('.m-editor-float-box')
      .filter({ has: page.locator('.m-editor-float-box-title', { hasText: '新增基础' }) })
      .first();
    await expect(box).toBeVisible();

    const inputs = box.locator('input:not([disabled]):visible');
    await inputs.nth(0).fill('e2eDs');
    await box.locator('button', { hasText: '确定' }).first().click();

    await expect(panel).toContainText('e2eDs');
    expect(errors).toEqual([]);
  });

  test('代码块删除确认浮层不被侧栏裁剪，确认后删除', async ({ page }) => {
    const errors = await openEditor(page);
    await openSidebarPanel(page, '代码编辑');

    const sidebar = page.locator('.m-editor-sidebar');

    // 删除守卫在依赖收集未完成前会拦住任何删除，先等首轮收集完成
    await waitForDepsReady(page, sidebar);

    // 默认代码块被节点事件引用着，删除会被绑定关系拦住；新建一个未引用的代码块来删
    await sidebar.locator('button:visible', { hasText: '新增' }).first().click();
    const box = floatBox(page, '新增代码');
    await expect(box).toBeVisible();
    const inputs = box.locator('input:not([disabled]):visible');
    await inputs.nth(0).fill('e2eDelete');
    await inputs.nth(1).fill('e2e 待删除');
    await box.locator('button', { hasText: '确定' }).first().click();
    await expect(sidebar).toContainText('e2eDelete');

    const row = sidebar.locator('.m-editor-tree-node', { hasText: 'e2eDelete' }).first();
    await row.hover();
    await row.locator('.delete-icon-wrapper').click();

    const popconfirm = page.locator('.el-popper:visible').filter({ hasText: '确定删除' }).first();
    await expect(popconfirm).toBeVisible();

    // 浮层挂在 body 而不是侧栏里：中心点 elementFromPoint 能命中浮层，说明没被侧栏 overflow 裁剪
    const popBox = await popconfirm.boundingBox();
    expect(popBox).not.toBeNull();
    const hit = await page.evaluate(
      ([x, y]) => {
        const el = document.elementFromPoint(x, y);
        const popper = el?.closest('.el-popper');
        return {
          text: popper?.textContent?.trim() ?? '',
          inSidebar: !!popper?.closest('.m-editor-sidebar'),
        };
      },
      [popBox!.x + popBox!.width / 2, popBox!.y + popBox!.height / 2],
    );
    expect(hit.text).toContain('确定删除');
    expect(hit.inSidebar).toBe(false);

    await popconfirm.locator('button', { hasText: 'Yes' }).click();
    await expect(sidebar.locator('.m-editor-tree-node', { hasText: 'e2eDelete' })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('代码块存在绑定关系时删除被拦截（等依赖就绪）', async ({ page }) => {
    await openEditor(page);
    await openSidebarPanel(page, '代码编辑');

    const sidebar = page.locator('.m-editor-sidebar');

    // 依赖是异步收集的（dev 下要等 runtime 就绪更久），等依赖子节点出现再验证删除守卫
    await waitForDepsReady(page, sidebar);
    const row = sidebar.locator('.m-editor-tree-node', { hasText: 'getData' }).first();

    await row.hover();
    await row.locator('.delete-icon-wrapper').click();

    await expect(page.locator('.el-message', { hasText: '代码块存在绑定关系，不可删除' })).toBeVisible();
    await expect(row).toHaveCount(1);
  });
});
