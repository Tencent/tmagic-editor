import { expect, type Page, test } from '@playwright/test';

import {
  layerNodes,
  nodeId,
  openEditor,
  selectLayerNode,
  selectNode,
  selectOption,
  stageFrame,
  stageNode,
  styleItem,
} from './helpers';

const dragComponentToStage = async (page: Page, text: string) => {
  const source = page.locator('.component-item', { hasText: text }).first();
  await expect(source).toBeVisible();
  await source.scrollIntoViewIfNeeded();

  // drop 绑在 stage container 上，加载遮罩（v-loading="stageLoading"）盖住画布时会吞掉 drop。
  // 等 runtime 页面渲染完（page-el-update 清掉 stageLoading）且遮罩淡出，再开始拖。
  await expect(stageFrame(page).locator('body')).toContainText('Tmagic editor');
  await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0);

  const sourceBox = await source.boundingBox();
  const targetBox = await page.locator('.m-editor-stage-container').first().boundingBox();
  expect(sourceBox).not.toBeNull();
  expect(targetBox).not.toBeNull();

  await page.mouse.move(sourceBox!.x + sourceBox!.width / 2, sourceBox!.y + sourceBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(sourceBox!.x + sourceBox!.width / 2 + 10, sourceBox!.y + sourceBox!.height / 2 + 10, {
    steps: 5,
  });
  await page.mouse.move(targetBox!.x + targetBox!.width / 2, targetBox!.y + targetBox!.height / 2, { steps: 25 });
  await page.mouse.up();
};

test.describe('画布交互', () => {
  test('从组件列表拖拽组件到画布', async ({ page }) => {
    const errors = await openEditor(page);
    const before = await layerNodes(page).count();

    await dragComponentToStage(page, '文本');

    await expect(layerNodes(page)).toHaveCount(before + 1);
    expect(errors).toEqual([]);
  });

  test('快捷键删除、撤销、复制与粘贴', async ({ page }) => {
    const errors = await openEditor(page);

    await selectLayerNode(page, '按钮');
    const before = await layerNodes(page).count();

    await page.keyboard.press('Delete');
    await expect(layerNodes(page)).toHaveCount(before - 1);

    // 删除后焦点丢失，先点回图层节点再触发快捷键
    await layerNodes(page).first().click();
    await page.keyboard.press('Control+z');
    await expect(layerNodes(page)).toHaveCount(before);

    await selectLayerNode(page, '按钮');
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(layerNodes(page)).toHaveCount(before + 1);

    expect(errors).toEqual([]);
  });

  test('调整按钮大小时保留组件的宽度限制', async ({ page }) => {
    const errors = await openEditor(page);
    const id = await selectNode(page, '按钮');
    const target = stageNode(page, id);
    await target.evaluate((el) => {
      const style = el.ownerDocument.createElement('style');
      style.textContent = `[data-tmagic-id="${el.getAttribute('data-tmagic-id')}"] { min-width: 160px; max-width: 240px; }`;
      el.ownerDocument.head.appendChild(style);
    });
    const width = styleItem(page, '宽度').locator('input:visible').first();
    await width.fill('200');
    await width.press('Enter');
    await expect.poll(async () => Math.round((await target.boundingBox())?.width ?? 0)).toBe(200);
    await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0);

    const handle = page.locator('.moveable-control.moveable-w:visible');
    await expect(handle).toBeVisible();
    const before = (await target.boundingBox())!;
    const right = before.x + before.width;

    // 拖左边缘越过最小和最大宽度时，组件的右边缘都应留在原处。
    for (const [delta, expectedWidth] of [
      [82, 160],
      [-95, 240],
    ]) {
      const box = (await handle.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + delta, y, { steps: 10 });
      await page.mouse.up();
      await expect(width).toHaveValue(String(expectedWidth));
      const after = (await target.boundingBox())!;
      expect(Math.abs(after.x + after.width - right)).toBeLessThan(1);
    }
    expect(errors).toEqual([]);
  });

  test('流式拖拽显示插入位置指示线并调整图层顺序', async ({ page }) => {
    const errors = await openEditor(page);
    const id = await selectNode(page, '按钮');
    // 非绝对定位的节点才走流式排序拖拽
    await selectOption(page, styleItem(page, '定位'), 'relative');
    await expect
      .poll(() => stageNode(page, id).evaluate((el) => getComputedStyle(el as HTMLElement).position))
      .toBe('relative');

    const layerOrder = async () => (await layerNodes(page).allTextContents()).map(nodeId);
    const before = await layerOrder();
    expect(before).toContain(id);
    const box = await stageFrame(page).locator(`[data-tmagic-id="${id}"]`).boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;

    // 编辑器加载遮罩淡出期间会盖住画布，点击会落在遮罩上清掉选中状态
    await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0);

    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 4, cy + 4, { steps: 3 });
    await page.mouse.move(cx + 4, cy + 120, { steps: 12 });

    const indicator = stageFrame(page).locator('[data-tmagic-id^="sort_indicator_el_"]');
    await expect(indicator).toHaveCount(1);
    expect(['top', 'bottom', 'left', 'right']).toContain(await indicator.getAttribute('data-sort-edge'));

    await page.mouse.up();
    await expect(indicator).toHaveCount(0);

    // 指示线在松开鼠标时就被移除，ActionManager 会异步通知编辑器排序。
    await expect.poll(async () => (await layerOrder()).indexOf(id)).toBeGreaterThan(before.indexOf(id));
    expect((await layerOrder()).sort()).toEqual(before.sort());
    expect(errors).toEqual([]);
  });
});
