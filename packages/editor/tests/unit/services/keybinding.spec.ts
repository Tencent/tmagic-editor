/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';

import keybinding from '@editor/services/keybinding';
import { KeyBindingCommand } from '@editor/type';

const editorService = vi.hoisted(() => ({
  get: vi.fn(() => [{ id: 'n1', type: 'text' }]),
  remove: vi.fn(),
  copy: vi.fn(),
  paste: vi.fn(),
  undo: vi.fn(),
  redo: vi.fn(),
  move: vi.fn(),
  selectNextNode: vi.fn(),
}));

const uiService = vi.hoisted(() => ({
  zoom: vi.fn(),
  set: vi.fn(),
  calcZoom: vi.fn(async () => 1.2),
}));

vi.mock('@editor/services/sdk-instance', async (importOriginal) => {
  const actual = await importOriginal<any>();
  const modEditor = await (() => ({ default: editorService }))();
  return {
    ...actual,
    editorService: modEditor.default,
  };
});
vi.mock('@editor/services/ui', () => ({ default: uiService }));

afterEach(() => {
  keybinding.reset();
  vi.clearAllMocks();
  editorService.get.mockReturnValue([{ id: 'n1', type: 'text' }]);
});

describe('keybinding service', () => {
  test('registerCommand / unregisterCommand', () => {
    const fn = vi.fn();
    keybinding.registerCommand('my-cmd', fn);
    expect((keybinding as any).commands['my-cmd']).toBe(fn);
    keybinding.unregisterCommand('my-cmd');
    expect((keybinding as any).commands['my-cmd']).toBeUndefined();
  });

  test('registeCommand / unregisteCommand 兼容别名', () => {
    const fn = vi.fn();
    keybinding.registeCommand('my-cmd-2', fn);
    expect((keybinding as any).commands['my-cmd-2']).toBe(fn);
    keybinding.unregisteCommand('my-cmd-2');
    expect((keybinding as any).commands['my-cmd-2']).toBeUndefined();
  });

  test('registerEl 不传 el 且 name !== global 时抛错', () => {
    expect(() => keybinding.registerEl('foo')).toThrow(/global/);
  });

  test('registerEl global 不需要 el', () => {
    expect(() => keybinding.registerEl('global')).not.toThrow();
  });

  test('registeEl 兼容别名', () => {
    expect(() => keybinding.registeEl('global')).not.toThrow();
  });

  test('register 同一条目去重', () => {
    keybinding.register([
      {
        command: 'cmd',
        keybinding: 'a',
        when: [['global', 'keydown']],
      } as any,
    ]);
    const before = (keybinding as any).bindingList.length;
    keybinding.register([
      {
        command: 'cmd',
        keybinding: 'a',
        when: [['global', 'keydown']],
      } as any,
    ]);
    const after = (keybinding as any).bindingList.length;
    expect(after).toBe(before);
  });

  test('unregisterEl 重置 binding bound 状态并清掉 controller', () => {
    keybinding.registerEl('global');
    keybinding.register([
      {
        command: 'cmd',
        keybinding: ['a', 'b'],
        when: [['global', 'keydown']],
      } as any,
    ]);
    keybinding.unregisterEl('global');
    expect((keybinding as any).controllers.has('global')).toBe(false);
    (keybinding as any).bindingList.forEach((item: any) => expect(item.bound).toBe(false));
  });

  test('unregisterEl 只重置同名容器的 bound，其它容器不受影响', () => {
    const stageEl = document.createElement('div');
    const layerEl = document.createElement('div');
    keybinding.registerEl('stage', stageEl);
    keybinding.registerEl('layer-panel', layerEl);
    keybinding.register([
      { command: 'cmd-stage', keybinding: 'a', when: [['stage', 'keydown']] } as any,
      { command: 'cmd-layer', keybinding: 'b', when: [['layer-panel', 'keydown']] } as any,
    ]);

    keybinding.unregisterEl('layer-panel');

    const { bindingList } = keybinding as any;
    expect(bindingList.find((item: any) => item.type === 'stage').bound).toBe(true);
    expect(bindingList.find((item: any) => item.type === 'layer-panel').bound).toBe(false);
  });

  test('registerEl 同名重复注册时销毁旧 controller 并在新元素上重新绑定', () => {
    const handler = vi.fn();
    keybinding.registerCommand('cmd', handler);
    keybinding.register([{ command: 'cmd', keybinding: 'a', when: [['stage', 'keydown']] } as any]);

    const oldEl = document.createElement('div');
    keybinding.registerEl('stage', oldEl);
    oldEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(handler).toHaveBeenCalledTimes(1);

    const newEl = document.createElement('div');
    keybinding.registerEl('stage', newEl);

    // 旧元素上的监听已销毁
    oldEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(handler).toHaveBeenCalledTimes(1);

    // 新元素上重新绑定生效
    newEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('register 数组 keybinding 按值去重，重复注册不会重复绑定', () => {
    const handler = vi.fn();
    const el = document.createElement('div');
    keybinding.registerCommand('cmd', handler);
    keybinding.registerEl('stage', el);

    keybinding.register([{ command: 'cmd', keybinding: ['a', 'b'], when: [['stage', 'keydown']] } as any]);
    keybinding.register([{ command: 'cmd', keybinding: ['a', 'b'], when: [['stage', 'keydown']] } as any]);

    expect((keybinding as any).bindingList).toHaveLength(1);

    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('命令不存在时不执行也不阻止默认行为', () => {
    const el = document.createElement('div');
    keybinding.registerEl('stage', el);
    keybinding.register([{ command: 'not-registered', keybinding: 'a', when: [['stage', 'keydown']] } as any]);

    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    el.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  test('按键来自输入框时不触发命令', () => {
    const handler = vi.fn();
    const el = document.createElement('div');
    const input = document.createElement('input');
    el.appendChild(input);

    keybinding.registerCommand('cmd', handler);
    keybinding.registerEl('stage', el);
    keybinding.register([{ command: 'cmd', keybinding: 'a', when: [['stage', 'keydown']] } as any]);

    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    input.dispatchEvent(event);

    expect(handler).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  test('allowInEditable 为 true 时输入框内仍然触发命令', () => {
    const handler = vi.fn();
    const el = document.createElement('div');
    const input = document.createElement('input');
    el.appendChild(input);

    keybinding.registerCommand('cmd', handler);
    keybinding.registerEl('stage', el);
    keybinding.register([
      { command: 'cmd', keybinding: 'a', when: [['stage', 'keydown']], allowInEditable: true } as any,
    ]);

    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    input.dispatchEvent(event);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  test('未配置 keybinding 的条目不绑定任何按键', () => {
    const handler = vi.fn();
    const el = document.createElement('div');
    keybinding.registerCommand('cmd', handler);
    keybinding.registerEl('stage', el);
    keybinding.register([{ command: 'cmd', when: [['stage', 'keydown']] } as any]);

    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true }));

    expect(handler).not.toHaveBeenCalled();
  });

  test('reset 清空所有 controllers + binding', () => {
    keybinding.registerEl('global');
    keybinding.register([{ command: 'cmd', keybinding: 'a', when: [['global', 'keydown']] } as any]);
    keybinding.reset();
    expect((keybinding as any).controllers.size).toBe(0);
    expect((keybinding as any).bindingList.length).toBe(0);
  });

  test('destroy 调用 reset', () => {
    keybinding.registerEl('global');
    keybinding.destroy();
    expect((keybinding as any).controllers.size).toBe(0);
  });

  test('getKeyconKeys ctrl 在 mac 下被替换为 meta', () => {
    const original = (keybinding as any).ctrlKey;
    (keybinding as any).ctrlKey = 'meta';
    const result = (keybinding as any).getKeyconKeys('ctrl+c');
    expect(result[0]).toEqual(['meta', 'c']);
    (keybinding as any).ctrlKey = original;
  });

  test('getKeyconKeys 数组形式', () => {
    const result = (keybinding as any).getKeyconKeys(['a', 'b+c']);
    expect(result).toHaveLength(2);
  });

  test('内置 DELETE/CUT 命令在 page 节点时不执行 remove', () => {
    editorService.get.mockReturnValue([{ id: 'p1', type: 'page' }]);
    (keybinding as any).commands[KeyBindingCommand.DELETE_NODE]();
    (keybinding as any).commands[KeyBindingCommand.CUT_NODE]();
    expect(editorService.remove).not.toHaveBeenCalled();
  });

  test('内置 COPY/CUT/PASTE/UNDO/REDO 命令', () => {
    const nodes = [{ id: 'n1', type: 'text' }];
    editorService.get.mockReturnValue(nodes);
    (keybinding as any).commands[KeyBindingCommand.COPY_NODE]();
    (keybinding as any).commands[KeyBindingCommand.CUT_NODE]();
    (keybinding as any).commands[KeyBindingCommand.PASTE_NODE]();
    (keybinding as any).commands[KeyBindingCommand.UNDO]();
    (keybinding as any).commands[KeyBindingCommand.REDO]();
    expect(editorService.copy).toHaveBeenCalledWith(nodes);
    expect(editorService.remove).toHaveBeenCalledWith(nodes, { historySource: 'shortcut' });
    expect(editorService.paste).toHaveBeenCalled();
    expect(editorService.undo).toHaveBeenCalled();
    expect(editorService.redo).toHaveBeenCalled();
  });

  test('内置缩放与移动命令', async () => {
    (keybinding as any).commands[KeyBindingCommand.ZOOM_IN]();
    (keybinding as any).commands[KeyBindingCommand.ZOOM_OUT]();
    (keybinding as any).commands[KeyBindingCommand.ZOOM_RESET]();
    await (keybinding as any).commands[KeyBindingCommand.ZOOM_FIT]();
    (keybinding as any).commands[KeyBindingCommand.MOVE_UP_1]();
    (keybinding as any).commands[KeyBindingCommand.MOVE_DOWN_10]();
    (keybinding as any).commands[KeyBindingCommand.MOVE_LEFT_1]();
    (keybinding as any).commands[KeyBindingCommand.MOVE_RIGHT_10]();
    (keybinding as any).commands[KeyBindingCommand.SWITCH_NODE]();
    expect(uiService.zoom).toHaveBeenCalledWith(0.1);
    expect(uiService.zoom).toHaveBeenCalledWith(-0.1);
    expect(uiService.set).toHaveBeenCalledWith('zoom', 1);
    expect(uiService.set).toHaveBeenCalledWith('zoom', 1.2);
    expect(editorService.move).toHaveBeenCalledWith(0, -1);
    expect(editorService.move).toHaveBeenCalledWith(0, 10);
    expect(editorService.selectNextNode).toHaveBeenCalled();
  });

  test('nodes 为空时 COPY/PASTE 不执行', () => {
    editorService.get.mockReturnValue(null);
    (keybinding as any).commands[KeyBindingCommand.COPY_NODE]();
    (keybinding as any).commands[KeyBindingCommand.PASTE_NODE]();
    expect(editorService.copy).not.toHaveBeenCalled();
    expect(editorService.paste).not.toHaveBeenCalled();
  });
});
