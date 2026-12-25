// @vitest-environment node
import { describe, expect, test } from 'vitest';

import type { MApp } from '@tmagic/core';
import { HookCodeType, HookType } from '@tmagic/core';

import { isHistoryReplayOptions } from '@editor/sdk';
import { LayerOffset } from '@editor/type';

import { createSdk } from './helpers';

/** 可读写的内存存储：node 环境下没有 localStorage，注入后才能断言 copyWithRelated 写入的内容 */
const createMemoryStorage = () => {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    /** 去掉 `protocol:` 前缀后解析出实际写入的数据 */
    read: (key: string) => {
      const raw = map.get(key);
      return raw === undefined ? null : JSON.parse(raw.slice(raw.indexOf(':') + 1));
    },
  };
};

/** 每个节点都带 style，便于测试位置相关的操作 */
const createStyledDsl = (): MApp =>
  ({
    id: 'app_1',
    type: 'app',
    items: [
      {
        id: 'page_1',
        type: 'page',
        name: 'page',
        style: { width: 375, height: 800 },
        items: [
          {
            id: 'text_1',
            type: 'text',
            text: 'a',
            style: { position: 'absolute', left: 10, top: 10, width: 100, height: 20 },
          },
          {
            id: 'text_2',
            type: 'text',
            text: 'b',
            style: { position: 'absolute', left: 20, top: 40, width: 100, height: 20 },
          },
          {
            id: 'text_3',
            type: 'text',
            text: 'c',
            style: { position: 'absolute', left: 30, top: 70, width: 100, height: 20 },
          },
          {
            id: 'container_1',
            type: 'container',
            style: { position: 'absolute', left: 0, top: 100, width: 300, height: 300 },
            items: [
              {
                id: 'button_1',
                type: 'button',
                style: { position: 'absolute', left: 5, top: 5, width: 50, height: 20 },
              },
            ],
          },
        ],
      },
      { id: 'page_2', type: 'page', name: 'page2', items: [{ id: 'text_9', type: 'text', text: 'z' }] },
    ],
    dataSources: [{ id: 'ds_1', type: 'base', title: 'ds', fields: [{ name: 'name' }], methods: [], events: [] }],
    codeBlocks: { code_1: { name: 'code', content: '() => {}', params: [] } },
  }) as any;

const createStyled = () => createSdk({ dsl: createStyledDsl() });

describe('editor：选择与高亮', () => {
  test('selectNextNode / selectNextPage', async () => {
    const sdk = createStyled();

    await sdk.editor.select('text_1');
    expect((await sdk.editor.selectNextNode())?.id).toBe('text_2');

    await sdk.editor.select('text_3');
    expect((await sdk.editor.selectNextNode())?.id).toBeTruthy();

    await sdk.editor.select('page_1');
    expect((await sdk.editor.selectNextNode())?.id).toBe('page_1');

    expect((await sdk.editor.selectNextPage()).id).toBe('page_2');
    expect((await sdk.editor.selectNextPage()).id).toBe('page_1');
  });

  test('selectNextPage 没有页面 / root 时报错', async () => {
    const sdk = createSdk({ dsl: null });
    await expect(sdk.editor.selectNextPage()).rejects.toThrow('page不能为空');
  });

  test('highlight / multiSelect', async () => {
    const sdk = createStyled();

    sdk.editor.highlight('text_1');
    expect(sdk.editor.get('highlightNode')?.id).toBe('text_1');
    sdk.editor.highlight('text_1');
    expect(sdk.editor.get('highlightNode')?.id).toBe('text_1');

    sdk.editor.multiSelect(['text_1', 'text_2', 'text_2', 'not-exist']);
    expect(sdk.editor.get('nodes').map((node) => node.id)).toEqual(['text_1', 'text_2']);
  });

  test('selectRoot', () => {
    const sdk = createStyled();
    sdk.editor.selectRoot();
    expect(sdk.editor.get('node')?.id).toBe('app_1');
  });
});

describe('editor：位置与层级', () => {
  test('alignCenter（单个 / 多个）', async () => {
    const sdk = createStyled();

    const one = (await sdk.editor.alignCenter(sdk.editor.getNodeById('text_1')!)) as any;
    expect(one).toBeTruthy();

    const many = await sdk.editor.alignCenter([sdk.editor.getNodeById('text_2')!, sdk.editor.getNodeById('text_3')!], {
      doNotPushHistory: true,
    });
    expect(Array.isArray(many)).toBe(true);
  });

  test('move 改变选中节点的位置', async () => {
    const sdk = createStyled();
    await sdk.editor.select('text_1');
    await sdk.editor.move(5, 6);

    const { style } = sdk.editor.getNodeById('text_1') as any;
    expect(style.left).toBe(15);
    expect(style.top).toBe(16);

    // 页面不可移动
    await sdk.editor.select('page_1');
    await sdk.editor.move(1, 1);
  });

  test('moveLayer', async () => {
    const sdk = createStyled();
    await sdk.editor.select('text_1');

    await sdk.editor.moveLayer(1);
    await sdk.editor.moveLayer(LayerOffset.BOTTOM);
    await sdk.editor.moveLayer(LayerOffset.TOP);

    const ids = (sdk.editor.getNodeById('page_1') as any).items.map((item: any) => item.id);
    expect(ids).toContain('text_1');

    const withId = await sdk.editor.moveLayerAndGetHistoryId(-1);
    expect(withId.historyIds.length).toBeGreaterThan(0);
  });

  test('moveToContainer / dragTo，含 *AndGetHistoryId', async () => {
    const sdk = createStyled();

    await sdk.editor.moveToContainer(
      [sdk.editor.getNodeById('text_1')!, sdk.editor.getNodeById('text_2')!],
      'container_1',
      {
        doNotSelect: true,
      },
    );
    const container = sdk.editor.getNodeById('container_1') as any;
    expect(container.items.map((item: any) => item.id)).toEqual(expect.arrayContaining(['text_1', 'text_2']));

    const moved = await sdk.editor.moveToContainerAndGetHistoryId(sdk.editor.getNodeById('text_3')!, 'container_1');
    expect(moved.historyIds.length).toBeGreaterThan(0);

    // 同容器内排序
    await sdk.editor.dragTo(sdk.editor.getNodeById('text_3')!, container, 0);
    expect(container.items[0].id).toBe('text_3');

    // 跨容器
    const page = sdk.editor.getNodeById('page_1') as any;
    const dragged = await sdk.editor.dragToAndGetHistoryId(sdk.editor.getNodeById('button_1')!, page, 0);
    expect(dragged.historyIds.length).toBeGreaterThan(0);
    expect(page.items[0].id).toBe('button_1');

    // 目标不是容器时什么也不做
    expect(
      await sdk.editor.dragTo(sdk.editor.getNodeById('text_1')!, sdk.editor.getNodeById('text_2') as any, 0),
    ).toBeUndefined();

    // 不能移动页面
    await expect(sdk.editor.moveToContainer(sdk.editor.getNodeById('page_2')!, 'container_1')).rejects.toThrow();
    await expect(sdk.editor.moveToContainer(sdk.editor.getNodeById('text_1')!, 'missing')).rejects.toThrow(
      '目标容器不存在',
    );
  });

  test('dragTo 对以不同 ID 形式重复选中的节点只移动一次', async () => {
    const items = ['a', 'b', 'c', 'd', 5].map((id) => ({ id, type: 'text' }));
    const { editor } = createSdk({
      dsl: { id: 'app_1', type: 'app', items: [{ id: 'page_1', type: 'page', items }] } as any,
    });
    const page = editor.getNodeById('page_1') as any;

    editor.multiSelect([5, '5']);
    await editor.dragTo(editor.get('nodes'), page, 5);

    expect(page.items.map((item: any) => item?.id)).toEqual(['a', 'b', 'c', 'd', 5]);
    expect(await editor.undo()).not.toBeNull();
    expect(await editor.undo()).toBeNull();
  });

  test('moveToContainer 内部 remove / add 的插件钩子拿到 historySource', async () => {
    const sdk = createStyled();
    const removeOptions: any[] = [];
    const addOptions: any[] = [];

    sdk.editor.usePlugin({
      beforeDoRemove: (node: any, options: any = {}) => {
        removeOptions.push(options);
        return [node, options];
      },
      beforeDoAdd: (config: any, parent: any, options: any = {}) => {
        addOptions.push(options);
        return [config, parent, options];
      },
    } as any);

    await sdk.editor.moveToContainer(sdk.editor.getNodeById('text_1')!, 'container_1', {
      doNotSelect: true,
      historySource: 'ai',
    });

    expect(removeOptions).toHaveLength(1);
    expect(removeOptions[0].historySource).toBe('ai');
    expect(removeOptions[0].doNotPushHistory).toBe(true);
    expect(addOptions).toHaveLength(1);
    expect(addOptions[0].historySource).toBe('ai');
  });

  test('sort 把 historyDescription / historySource 透传给内部 update', async () => {
    const sdk = createStyled();
    const updateData: any[] = [];

    sdk.editor.usePlugin({
      beforeDoUpdate: (config: any, data: any = {}) => {
        updateData.push(data);
        return [config, data];
      },
    } as any);

    await sdk.editor.select('text_1');
    await sdk.editor.sort('text_1', 'text_2', { historyDescription: 'sort-desc', historySource: 'stage' });

    expect(updateData).toHaveLength(1);
    expect(updateData[0].historyDescription).toBe('sort-desc');
    expect(updateData[0].historySource).toBe('stage');
  });

  test('isHistoryReplayOptions 区分撤销 / 重做回放与真实编辑', async () => {
    const sdk = createStyled();
    const flags: boolean[] = [];

    sdk.editor.usePlugin({
      beforeDoRemove: (node: any, options: any = {}) => {
        flags.push(isHistoryReplayOptions(options));
        return [node, options];
      },
    } as any);

    // 真实删除：不是回放
    await sdk.editor.remove(sdk.editor.getNodeById('text_1')!, { doNotSelect: true });
    expect(flags).toEqual([false]);

    // 撤销「新增」→ 回放链路删除节点
    await sdk.editor.add({ type: 'text', text: 'new' } as any, sdk.editor.getNodeById('page_1') as any, {
      doNotSelect: true,
    });
    await sdk.editor.undo();
    expect(flags.at(-1)).toBe(true);

    // 普通调用方无法伪造回放标记
    expect(isHistoryReplayOptions({ isHistoryOp: true } as any)).toBe(false);
    expect(isHistoryReplayOptions(undefined)).toBe(false);
  });
});

describe('editor：历史', () => {
  test('撤销 / 重做触发的 editor change 带 isHistoryOp 标记', async () => {
    const sdk = createStyled();
    const events: any[] = [];
    const handler = (event: any) => events.push(event);
    sdk.editor.on('change', handler);

    await sdk.editor.update({ id: 'text_1', type: 'text', text: 'a1' } as any, {
      changeRecords: [{ propPath: 'text', value: 'a1' }],
    });
    expect(events.at(-1)?.isHistoryOp).toBe(false);

    await sdk.editor.undo();
    expect(events.at(-1)?.isHistoryOp).toBe(true);

    await sdk.editor.redo();
    expect(events.at(-1)?.isHistoryOp).toBe(true);

    sdk.editor.off('change', handler);
  });

  test('外部传入 isHistoryOp 不会把真实编辑标成历史回放', async () => {
    const sdk = createStyled();
    const events: any[] = [];
    const handler = (event: any) => events.push(event);
    sdk.editor.on('change', handler);

    await sdk.editor.update(
      { id: 'text_1', type: 'text', text: 'a2' } as any,
      { changeRecords: [{ propPath: 'text', value: 'a2' }], isHistoryOp: true } as any,
    );
    expect(events.at(-1)?.isHistoryOp).toBe(false);

    await sdk.editor.remove(sdk.editor.getNodeById('text_2')!, { isHistoryOp: true } as any);
    expect(events.at(-1)?.isHistoryOp).toBe(false);

    sdk.editor.off('change', handler);
  });

  test('未超容量时撤到底回到加载时的初始 DSL', async () => {
    const sdk = createStyled();
    const { editor } = sdk;
    const initialDsl = JSON.parse(JSON.stringify(editor.get('root')));

    await editor.update({ id: 'text_1', type: 'text', text: 'edit-1' } as any, {
      changeRecords: [{ propPath: 'text', value: 'edit-1' }],
    });
    await editor.update({ id: 'text_2', type: 'text', text: 'edit-2' } as any, {
      changeRecords: [{ propPath: 'text', value: 'edit-2' }],
    });
    expect((editor.getNodeById('text_1') as any)?.text).toBe('edit-1');

    await editor.gotoPageStep(0);

    expect((editor.getNodeById('text_1') as any)?.text).toBe('a');
    expect((editor.getNodeById('text_2') as any)?.text).toBe('b');
    expect(JSON.parse(JSON.stringify(editor.get('root')))).toEqual(initialDsl);
    expect(sdk.history.isInitialReachable('page', 'page_1')).toBe(true);
  });

  test('撤销删除补发的 add change 也带 isHistoryOp', async () => {
    const sdk = createStyled();
    const events: any[] = [];
    const handler = (event: any) => events.push(event);
    sdk.editor.on('change', handler);

    await sdk.editor.remove(sdk.editor.getNodeById('text_1')!);
    events.length = 0;
    await sdk.editor.undo();

    expect(events.some((event) => event.type === 'add' && event.isHistoryOp === true)).toBe(true);
    sdk.editor.off('change', handler);
  });

  test('连续同来源 set root 合并后仍可撤销到初始状态', async () => {
    const sdk = createStyled();
    const clone = (v: any) => JSON.parse(JSON.stringify(v));
    const v1 = clone(sdk.editor.get('root'));
    v1.items[0].items[0].text = 'v1';
    const v2 = clone(sdk.editor.get('root'));
    v2.items[0].items[0].text = 'v2';

    sdk.editor.set('root', v1, { historySource: 'root-code' });
    sdk.editor.set('root', v2, { historySource: 'root-code' });

    const steps = sdk.history.getStepList('page', 'page_1');
    // initial + 一条合并后的 rootStep；合并时 oldSchema 要追溯到最早那一版
    expect(steps).toHaveLength(2);
    expect((steps[1].step.diff?.[0] as any).oldSchema.items[0].text).toBe('a');
    expect((steps[1].step.diff?.[0] as any).newSchema.items[0].text).toBe('v2');

    await sdk.editor.undo();
    expect((sdk.editor.get('root') as any).items[0].items[0].text).toBe('a');
    expect(sdk.history.canUndo('page', 'page_1')).toBe(false);
  });

  test('set root 来源不同时保留完整变更链条', () => {
    const sdk = createStyled();
    const clone = (v: any) => JSON.parse(JSON.stringify(v));
    const v1 = clone(sdk.editor.get('root'));
    v1.items[0].items[0].text = 'v1';
    const v2 = clone(sdk.editor.get('root'));
    v2.items[0].items[0].text = 'v2';

    sdk.editor.set('root', v1, { historySource: 'root-code' });
    sdk.editor.set('root', v2, { historySource: 'api' });
    expect(sdk.history.getStepList('page', 'page_1')).toHaveLength(3);
  });

  test('gotoPageStep / revertPageStep / revertPageStepById', async () => {
    const sdk = createStyled();

    await sdk.editor.update({ id: 'text_1', text: 'a1' } as any, {
      changeRecords: [{ propPath: 'text', value: 'a1' }],
    });
    await sdk.editor.update({ id: 'text_2', text: 'b1' } as any, {
      changeRecords: [{ propPath: 'text', value: 'b1' }],
    });
    const added = (await sdk.editor.add({ type: 'text', text: 'new' } as any)) as any;
    await sdk.editor.remove(sdk.editor.getNodeById('text_3')!);

    // 回滚第一次更新，不影响后面的更新；返回值必须是真正的 step，而不是事件参数里的 stepType 字符串
    const reverted = await sdk.editor.revertPageStep(1);
    expect(reverted).not.toBeNull();
    expect(typeof reverted).toBe('object');
    expect(reverted?.opType).toBe('update');
    expect(reverted?.source).toBe('rollback');
    expect(reverted?.uuid).toBeTruthy();
    expect((sdk.editor.getNodeById('text_1') as any).text).toBe('a');
    expect((sdk.editor.getNodeById('text_2') as any).text).toBe('b1');

    // 回滚新增 / 删除
    const listLength = sdk.history.getStepList('page', 'page_1').length;
    expect((await sdk.editor.revertPageStep(3))?.uuid).toBeTruthy();
    expect(sdk.editor.getNodeById(added.id)).toBeFalsy();
    expect(sdk.history.getStepList('page', 'page_1').length).toBeGreaterThan(listLength - 1);

    // 初始基线不可回滚 / 越界
    expect(await sdk.editor.revertPageStep(0)).toBeNull();
    expect(await sdk.editor.revertPageStep(99)).toBeNull();

    const { step } = sdk.history.getStepList('page', 'page_1')[2];
    const byId = await sdk.editor.revertPageStepById([step.uuid!, 'not-found']);
    expect(byId[0]?.opType).toBe('update');
    expect(byId[1]).toBeNull();

    const cursor = await sdk.editor.gotoPageStep(0);
    expect(cursor).toBeLessThanOrEqual(1);
    expect((sdk.editor.getNodeById('text_2') as any).text).toBe('b');

    const end = await sdk.editor.gotoPageStep(99);
    expect(end).toBeGreaterThan(0);
  });

  test('没有选中页面时 undo / redo 返回 null', async () => {
    const sdk = createSdk({ dsl: null });
    expect(await sdk.editor.undo()).toBeNull();
    expect(await sdk.editor.redo()).toBeNull();
  });

  test('撤销新增 / 删除 / 更新各类历史', async () => {
    const sdk = createStyled();

    const added = (await sdk.editor.add({ type: 'text', text: 'n1' } as any)) as any;
    await sdk.editor.undo();
    expect(sdk.editor.getNodeById(added.id)).toBeNull();
    await sdk.editor.redo();
    expect((sdk.editor.getNodeById(added.id) as any).text).toBe('n1');
    await sdk.editor.undo();

    await sdk.editor.remove(sdk.editor.getNodeById('text_1')!);
    expect(sdk.editor.getNodeById('text_1')).toBeNull();
    await sdk.editor.undo();
    expect(sdk.editor.getNodeById('text_1')).toBeTruthy();
    await sdk.editor.redo();
    expect(sdk.editor.getNodeById('text_1')).toBeNull();
    await sdk.editor.undo();

    await sdk.editor.update({ id: 'text_2', text: 'u' } as any);
    await sdk.editor.undo();
    expect((sdk.editor.getNodeById('text_2') as any).text).toBe('b');
    await sdk.editor.redo();

    expect((sdk.editor.getNodeById('text_2') as any).text).toBe('u');
  });
});

describe('editor：copyWithRelated / paste', () => {
  test('copyWithRelated 把关联节点一起复制', () => {
    const dsl = createStyledDsl();
    (dsl.items[0].items![0] as any).relate = 'text_2';
    const storage = createMemoryStorage();
    const sdk = createSdk({ dsl, storage: storage as any });

    sdk.editor.copyWithRelated(sdk.editor.getNodeById('text_1')!, {
      type: 'relate' as any,
      isTarget: (key: string | number, value: any) => key === 'relate' && !!value,
    } as any);

    // 关联节点 text_2 被一并收集进复制数据
    expect(storage.read('tmagic:$MagicEditorCopyData').map((node: any) => node.id)).toEqual(['text_1', 'text_2']);
  });

  test('粘贴选中节点的副本时放进它的父节点', async () => {
    const sdk = createStyled();
    await sdk.editor.select('text_1');
    await sdk.editor.copy(sdk.editor.getNodeById('text_1')!);

    const pasted = (await sdk.editor.paste({}, undefined, { doNotSelect: true })) as any;
    expect(sdk.editor.getParentById(Array.isArray(pasted) ? pasted[0].id : pasted.id)?.id).toBe('page_1');
  });
});

describe('props：关联 id', () => {
  test('setNewItemId 记录映射，replaceRelateId 替换关联 id', () => {
    const sdk = createSdk();
    const origin = [
      { id: 'a', type: 'text', relate: 'b' },
      { id: 'b', type: 'text', items: [{ id: 'c', type: 'text', relate: 'a' }] },
    ] as any[];

    const copied = JSON.parse(JSON.stringify(origin));
    sdk.props.clearRelateId();
    copied.forEach((config: any) => {
      sdk.props.setNewItemId(config);
      config.items?.forEach((item: any) => sdk.props.setNewItemId(item));
    });

    sdk.props.replaceRelateId(origin, copied, {
      type: 'relate' as any,
      isTarget: (key: string | number, value: any) => key === 'relate' && !!value,
    } as any);

    expect(copied[0].relate).toBe(copied[1].id);

    // 没有映射时什么也不做
    sdk.props.clearRelateId();
    sdk.props.replaceRelateId(origin, copied, { type: 'relate' as any, isTarget: () => false } as any);
  });

  test('area 类型使用 button 的配置', async () => {
    const sdk = createSdk({ propsValues: { button: { text: 'btn' } } });
    await sdk.ready;
    const value = (await sdk.props.getPropsValue('area')) as any;
    expect(value.className).toBe('action-area');
    expect(await sdk.props.getPropsConfig('area')).toBeTruthy();
  });

  test('props 的 usePlugin', async () => {
    const sdk = createSdk();
    sdk.props.usePlugin({ afterGetPropsConfig: async () => [{ name: 'plugin' }] } as any);
    sdk.codeBlock.usePlugin({} as any);
    sdk.dataSource.usePlugin({} as any);
    sdk.editor.usePlugin({} as any);
  });
});

describe('codeBlock', () => {
  test('goto / revert / revertById / 历史', async () => {
    const sdk = createStyled();
    const { codeBlock } = sdk;

    await codeBlock.setCodeDslById('code_2', { name: 'c2', content: '() => 1', params: [] });
    await codeBlock.setCodeDslById(
      'code_2',
      { name: 'c2-new', content: '() => 2', params: [] },
      {
        changeRecords: [{ propPath: 'name', value: 'c2-new' }],
      },
    );
    await codeBlock.setCodeDslById(
      'code_2',
      { name: 'c2-3', content: '() => 3', params: [] },
      {
        changeRecords: [{ propPath: '', value: {} }],
      },
    );
    await codeBlock.deleteCodeDslByIds(['code_2']);

    // 回滚删除 -> 写回
    const list = sdk.history.getStepList('codeBlock', 'code_2');
    expect(await codeBlock.revert('code_2', list.length - 1)).toBeTruthy();
    expect(codeBlock.getCodeContentById('code_2')).toBeTruthy();

    // 局部回滚更新
    expect(await codeBlock.revert('code_2', 1)).toBeTruthy();
    // 回滚带空 propPath 的更新 -> 整体替换
    expect(await codeBlock.revert('code_2', 2)).toBeTruthy();
    // 回滚新增 -> 删除
    expect(await codeBlock.revert('code_2', 0)).toBeTruthy();
    expect(codeBlock.getCodeContentById('code_2')).toBeFalsy();

    // 更新类但没有 changeRecords 的不可回滚；越界为 null
    expect(await codeBlock.revert('code_2', 99)).toBeNull();

    const { step } = sdk.history.getStepList('codeBlock', 'code_2')[0];
    expect((await codeBlock.revertById([step.uuid!, 'missing']))[1]).toBeNull();

    // goto
    const total = sdk.history.getStepList('codeBlock', 'code_2').length;
    expect(await codeBlock.goto('code_2', 1)).toBe(1);
    expect(await codeBlock.goto('code_2', total)).toBe(total);
    expect(await codeBlock.goto('code_2', -1)).toBe(0);
  });

  test('undo / redo 单个代码块', async () => {
    const sdk = createStyled();
    await sdk.codeBlock.setCodeDslById(
      'code_1',
      { name: 'changed' },
      { changeRecords: [{ propPath: 'name', value: 'changed' }] },
    );
    expect(await sdk.codeBlock.undo('code_1')).toBeTruthy();
    expect(sdk.codeBlock.getCodeContentById('code_1')?.name).toBe('code');
    expect(await sdk.codeBlock.redo('code_1')).toBeTruthy();
    expect(sdk.codeBlock.getCodeContentById('code_1')?.name).toBe('changed');
  });

  test('copyWithRelated 复制节点关联的代码块', () => {
    const dsl = createStyledDsl();
    (dsl.items[0].items![0] as any)[HookType.HOOK_TYPE] = HookType.CODE;
    (dsl.items[0].items![0] as any).hooks = [
      { hookType: HookType.CODE, hookData: [{ codeType: HookCodeType.CODE, codeId: 'code_1' }] },
    ];
    const storage = createMemoryStorage();
    const sdk = createSdk({ dsl, storage: storage as any });

    // 收集器拿到的是完整路径（如 hooks[0].hookData[0].codeId），按后缀匹配
    sdk.codeBlock.copyWithRelated(sdk.editor.getNodeById('text_1')!, {
      type: 'code-block' as any,
      isTarget: (key: string | number, value: any) => String(key).endsWith('codeId') && !!value,
    } as any);

    expect(Object.keys(storage.read('tmagic:$MagicEditorCopyCode'))).toEqual(['code_1']);
  });

  test('copyWithRelated 没有收集器时写入空数据', () => {
    const storage = createMemoryStorage();
    const sdk = createSdk({ storage: storage as any });

    sdk.codeBlock.copyWithRelated(sdk.editor.getNodeById('text_1')!);
    sdk.codeBlock.copyWithRelated([], { type: 'code-block' as any, isTarget: () => true } as any);

    expect(storage.read('tmagic:$MagicEditorCopyCode')).toEqual({});
  });
});

describe('dataSource', () => {
  test('goto / revert / revertById / undo / redo', () => {
    const sdk = createStyled();
    const { dataSource } = sdk;

    dataSource.add({ id: 'ds_2', type: 'base', title: 'two', fields: [], methods: [], events: [] } as any);
    dataSource.update({ id: 'ds_2', type: 'base', title: 'three', fields: [], methods: [], events: [] } as any, {
      changeRecords: [{ propPath: 'title', value: 'three' }],
    });
    dataSource.update({ id: 'ds_2', type: 'base', title: 'four', fields: [], methods: [], events: [] } as any, {
      changeRecords: [{ propPath: '', value: {} }],
    });
    dataSource.update({ id: 'ds_2', type: 'base', title: 'five', fields: [], methods: [], events: [] } as any);
    dataSource.remove('ds_2');

    const total = sdk.history.getStepList('dataSource', 'ds_2').length;

    // 回滚删除 -> 写回
    expect(dataSource.revert('ds_2', total - 1)).toBeTruthy();
    expect(dataSource.getDataSourceById('ds_2')).toBeTruthy();

    // 局部回滚 / 整体回滚
    expect(dataSource.revert('ds_2', 1)).toBeTruthy();
    expect(dataSource.revert('ds_2', 2)).toBeTruthy();
    // 没有 changeRecords 的更新不可回滚
    expect(dataSource.revert('ds_2', 3)).toBeNull();
    expect(dataSource.revert('ds_2', 99)).toBeNull();
    // 回滚新增 -> 删除
    expect(dataSource.revert('ds_2', 0)).toBeTruthy();
    expect(dataSource.getDataSourceById('ds_2')).toBeFalsy();

    const { step } = sdk.history.getStepList('dataSource', 'ds_2')[0];
    expect(dataSource.revertById([step.uuid!, 'missing'])[1]).toBeNull();

    const { length } = sdk.history.getStepList('dataSource', 'ds_2');
    expect(dataSource.goto('ds_2', 1)).toBe(1);
    expect(dataSource.goto('ds_2', length)).toBe(length);
    expect(dataSource.goto('ds_2', -1)).toBe(0);

    expect(dataSource.undo('ds_2')).toBeNull();
    expect(dataSource.redo('ds_2')).toBeTruthy();
  });

  test('copyWithRelated 复制节点关联的数据源', () => {
    const storage = createMemoryStorage();
    const sdk = createSdk({ storage: storage as any });
    (sdk.editor.getNodeById('text_1') as any).dsField = ['ds_1', 'name'];

    sdk.dataSource.copyWithRelated(sdk.editor.getNodeById('text_1')!, {
      type: 'data-source' as any,
      isTarget: (key: string | number, value: any) => key === 'dsField' && Array.isArray(value),
    } as any);

    expect(storage.read('tmagic:$MagicEditorCopyDataSource').map((ds: any) => ds.id)).toEqual(['ds_1']);
  });

  test('copyWithRelated 没有收集器时写入空数组', () => {
    const storage = createMemoryStorage();
    const sdk = createSdk({ storage: storage as any });

    sdk.dataSource.copyWithRelated(sdk.editor.getNodeById('text_1')!);
    sdk.dataSource.copyWithRelated([], { type: 'data-source' as any, isTarget: () => true } as any);

    expect(storage.read('tmagic:$MagicEditorCopyDataSource')).toEqual([]);
  });
});
