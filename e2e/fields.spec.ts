import { expect, test } from '@playwright/test';

import {
  buttonExact,
  closeStylePanel,
  eventSelectScope,
  floatBox,
  openEditor,
  openPropsTab,
  openSidebarPanel,
  propItem,
  propItemExact,
  selectNode,
  selectOption,
  stageNode,
  styleItem,
} from './helpers';

test.describe('字段组件', () => {
  test('样式文本输入：修改宽度同步画布', async ({ page }) => {
    const errors = await openEditor(page);
    const id = await selectNode(page, '按钮');

    const width = styleItem(page, '宽度').locator('input:visible').first();
    await width.fill('200');
    await width.press('Enter');

    await expect.poll(async () => Math.round((await stageNode(page, id).boundingBox())?.width ?? 0)).toBe(200);
    expect(errors).toEqual([]);
  });

  test('样式下拉选择：修改 overflow 同步画布', async ({ page }) => {
    const errors = await openEditor(page);
    const id = await selectNode(page, '按钮');

    await selectOption(page, styleItem(page, 'overflow'), 'hidden');

    await expect
      .poll(() => stageNode(page, id).evaluate((el) => getComputedStyle(el as HTMLElement).overflow))
      .toBe('hidden');
    expect(errors).toEqual([]);
  });

  test('样式单选图标组：切换布局模式同步画布', async ({ page }) => {
    const errors = await openEditor(page);
    const id = await selectNode(page, '按钮');

    await styleItem(page, '模式').locator('input[value="flex"]').first().click({ force: true });

    await expect
      .poll(() => stageNode(page, id).evaluate((el) => getComputedStyle(el as HTMLElement).display))
      .toBe('flex');
    expect(errors).toEqual([]);
  });

  test('颜色选择器：填入色值并确认后同步画布背景色', async ({ page }) => {
    const errors = await openEditor(page);
    const id = await selectNode(page, '按钮');

    await styleItem(page, '背景色').locator('.el-color-picker__trigger').first().click();

    const panel = page.locator('.el-color-picker__panel:visible').first();
    await expect(panel).toBeVisible();

    // 取色面板需要点 OK 才把色值写回表单
    await panel.locator('input').first().fill('#00ff00');
    await panel.locator('button', { hasText: 'OK' }).first().click();

    await expect
      .poll(() => stageNode(page, id).evaluate((el) => getComputedStyle(el as HTMLElement).backgroundColor))
      .toBe('rgb(0, 255, 0)');
    expect(errors).toEqual([]);
  });

  test('开关：切换禁用代码块后重新选中仍保持', async ({ page }) => {
    const errors = await openEditor(page);
    await selectNode(page, '按钮');
    await closeStylePanel(page);
    await openPropsTab(page, '高级');

    const item = propItem(page, '禁用代码块');
    await expect(item.locator('.el-switch')).not.toHaveClass(/is-checked/);
    await item.locator('.el-switch').first().click();
    await expect(item.locator('.el-switch')).toHaveClass(/is-checked/);

    await selectNode(page, '文本');
    await selectNode(page, '按钮');
    await closeStylePanel(page);
    await openPropsTab(page, '高级');
    await expect(propItem(page, '禁用代码块').locator('.el-switch')).toHaveClass(/is-checked/);
    expect(errors).toEqual([]);
  });

  test('代码块选择：添加 Created 钩子并绑定代码块', async ({ page }) => {
    const errors = await openEditor(page);
    await selectNode(page, '按钮');
    await closeStylePanel(page);
    await openPropsTab(page, '高级');

    await buttonExact(page, '添加Created').first().click();

    const created = propItem(page, 'Created');
    const typeItem = created
      .locator('.el-form-item')
      .filter({ has: page.locator('.el-form-item__label', { hasText: '代码类型' }) })
      .first();
    await expect(typeItem).toHaveCount(1);
    await selectOption(page, typeItem, '代码块');

    const codeItem = created
      .locator('.el-form-item')
      .filter({ has: page.locator('.el-form-item__label', { hasText: '代码块' }) })
      .first();
    await expect(codeItem.locator('.m-fields-code-select-col')).toHaveCount(1);
    await selectOption(page, codeItem, 'getData');

    await expect(codeItem).toContainText('getData');
    expect(errors).toEqual([]);
  });

  test('事件配置：选择事件类型并渲染联动组件选择器', async ({ page }) => {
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

    await expect(scope.locator('.m-fields-ui-select')).toHaveCount(1);
    await expect(
      scope.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: '动作' }) }),
    ).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('事件配置：联动类型选择「代码」后渲染代码块选择器', async ({ page }) => {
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

    const select = linkTypeItem.locator('.el-select').first();
    const codeOption = page.locator('.el-select__popper:visible .el-select-dropdown__item', { hasText: '代码' });

    await select.click();
    if ((await codeOption.count()) === 0) {
      // 首次点击会触发上一个字段的 blur 校验并重渲染，下拉不会展开，校验完成后再点一次
      await select.click();
    }
    await codeOption.first().click();

    await expect(scope.locator('.m-fields-code-select-col')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('显示条件：新增条件组与条件', async ({ page }) => {
    await openEditor(page);
    await selectNode(page, '按钮');
    await closeStylePanel(page);
    await openPropsTab(page, '显示条件');

    await buttonExact(page, '新增条件组').first().click();
    await expect(buttonExact(page, '新增条件')).toHaveCount(1);

    await buttonExact(page, '新增条件').first().click();

    await expect(propItemExact(page, '字段')).toHaveCount(1);
    await expect(propItemExact(page, '条件')).toHaveCount(1);
    await expect(propItemExact(page, '值')).toHaveCount(1);
  });

  test('页面片选择器：创建页面片后选择并回显', async ({ page }) => {
    const errors = await openEditor(page);

    // 页面片选择器的选项来自页面栏里的页面片，需要先创建一个
    await page.locator('#m-editor-page-bar-add-icon').hover();
    await page.locator('.data-source-list-panel-add-menu button', { hasText: '页面片' }).first().click();
    await expect(page.locator('.m-editor-page-bar-item', { hasText: 'page-fragment_index' })).toHaveCount(1);

    // 新增页面片后编辑器会切到该页面片（src 模式有延迟，dist 模式立即切换），
    // 先切回普通页面再放容器，否则容器落在页面片内部并指向自身
    await page
      .locator('.m-editor-page-bar-item')
      .filter({ hasText: /^\s*index\s*$/ })
      .first()
      .click();
    await expect(page.locator('.m-editor-page-bar-item.active')).toHaveText('index');

    await openSidebarPanel(page, '组件');
    await page.locator('.component-item', { hasText: '页面片容器' }).first().click();
    await selectNode(page, '页面片容器');
    await closeStylePanel(page);

    const field = page.locator('.m-editor-props-property-panel .m-fields-page-fragment-select').first();
    await expect(field).toBeVisible();

    await field.locator('.el-select').first().click();
    await page
      .locator('.el-select__popper:visible .el-select-dropdown__item', { hasText: 'page-fragment_index' })
      .first()
      .click();

    await expect(field).toContainText('page-fragment_index');
    expect(errors).toEqual([]);
  });

  test('新增数据源面板：页签、字段表格与必填项', async ({ page }) => {
    const errors = await openEditor(page);

    await openSidebarPanel(page, '数据源');
    const panel = page.locator('.data-source-list-panel').first();
    await panel.locator('button:visible', { hasText: '新增' }).first().hover();
    await page.locator('.data-source-list-panel-add-menu button', { hasText: '基础' }).first().click();

    const box = floatBox(page, '新增基础');
    await expect(box).toBeVisible();
    for (const tab of ['数据定义', '方法定义', '事件配置', 'mock数据']) {
      await expect(box.locator('.el-tabs__item', { hasText: tab })).toHaveCount(1);
    }

    await expect(
      box.locator('.m-editor-data-source-fields').first().locator('th', { hasText: '属性名称' }),
    ).toHaveCount(1);
    await expect(box.locator('.m-editor-data-source-methods')).toHaveCount(1);
    await expect(box.locator('.el-form-item.is-required').first()).toContainText('名称');
    await expect(buttonExact(box, '确定')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('编辑数据源面板：字段行与行内操作', async ({ page }) => {
    const errors = await openEditor(page);

    await openSidebarPanel(page, '数据源');
    await page.locator('.data-source-list-panel .tree-node-label').first().hover();
    await page.locator('.data-source-list-panel button.edit-icon').first().click();

    const box = floatBox(page, '编辑button');
    await expect(box).toBeVisible();
    await expect(box.locator('.el-tabs__item', { hasText: '数据定义' })).toHaveCount(1);

    const fields = box.locator('.m-editor-data-source-fields').first();
    await expect(fields.locator('.el-table__row').first()).toBeVisible();
    await expect(fields.locator('button', { hasText: '编辑' }).first()).toBeVisible();

    await box.locator('.el-tabs__item', { hasText: '方法定义' }).first().click();
    await expect(box.locator('.m-editor-data-source-methods').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('数据源字段：添加弹框提交后表格新增一行', async ({ page }) => {
    const errors = await openEditor(page);

    await openSidebarPanel(page, '数据源');
    const panel = page.locator('.data-source-list-panel').first();
    await panel.locator('button:visible', { hasText: '新增' }).first().hover();
    await page.locator('.data-source-list-panel-add-menu button', { hasText: '基础' }).first().click();

    const box = floatBox(page, '新增基础');
    await expect(box).toBeVisible();

    const fields = box.locator('.m-editor-data-source-fields').first();
    const before = await fields.locator('.el-table__row').count();

    // 「添加」打开的是新增属性弹框，提交后才会新增一行
    await buttonExact(fields, '添加').first().click();

    const dialog = floatBox(page, '新增属性');
    await expect(dialog).toBeVisible();

    const dialogItem = (label: string) =>
      dialog
        .locator('.el-form-item')
        .filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*${label}\\s*$`) }) })
        .first();

    await dialogItem('字段名称').locator('input').first().fill('e2eField');
    await dialogItem('展示名称').locator('input').first().fill('E2E 字段');
    await buttonExact(dialog, '确定').first().click();

    await expect(dialog).toHaveCount(0);
    await expect(fields.locator('.el-table__row')).toHaveCount(before + 1);
    await expect(fields).toContainText('E2E 字段');
    expect(errors).toEqual([]);
  });
});
