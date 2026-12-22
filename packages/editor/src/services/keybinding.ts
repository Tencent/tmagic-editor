import KeyController, { KeyControllerEvent } from 'keycon';

import { Env } from '@tmagic/core';
import { isPageOrFragment } from '@tmagic/utils';

import BaseService from '@editor/sdk/services/BaseService';
import { KeyBindingCacheItem, KeyBindingCommand, KeyBindingItem } from '@editor/type';

import { editorService } from './sdk-instance';
import uiService from './ui';

/**
 * 按键事件是否来自可编辑元素
 *
 * 画布（native 渲染）与组件树容器内可能存在输入框，在其中输入时不能触发删除、撤销等快捷键。
 * 全局调试类快捷键需要在其面板的输入框里也能唤起，可通过 `allowInEditable` 跳过该判断。
 */
const isEditableTarget = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el?.tagName) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

class Keybinding extends BaseService {
  public ctrlKey = new Env().isMac ? 'meta' : 'ctrl';

  private controllers = new Map<string, KeyController>();

  private bindingList: KeyBindingCacheItem[] = [];

  private commands: Record<KeyBindingCommand | string, (e: KeyboardEvent) => void | Promise<void>> = {
    [KeyBindingCommand.DELETE_NODE]: () => {
      const nodes = editorService.get('nodes');

      if (!nodes || isPageOrFragment(nodes[0])) return;
      editorService.remove(nodes, { historySource: 'shortcut' });
    },
    [KeyBindingCommand.COPY_NODE]: () => {
      const nodes = editorService.get('nodes');
      nodes && editorService.copy(nodes);
    },
    [KeyBindingCommand.CUT_NODE]: () => {
      const nodes = editorService.get('nodes');

      if (!nodes || isPageOrFragment(nodes[0])) return;
      editorService.copy(nodes);
      editorService.remove(nodes, { historySource: 'shortcut' });
    },
    [KeyBindingCommand.PASTE_NODE]: () => {
      const nodes = editorService.get('nodes');
      nodes && editorService.paste({ offsetX: 10, offsetY: 10 }, undefined, { historySource: 'shortcut' });
    },
    [KeyBindingCommand.UNDO]: () => {
      editorService.undo();
    },
    [KeyBindingCommand.REDO]: () => {
      editorService.redo();
    },
    [KeyBindingCommand.ZOOM_IN]: () => {
      uiService.zoom(0.1);
    },
    [KeyBindingCommand.ZOOM_OUT]: () => {
      uiService.zoom(-0.1);
    },
    [KeyBindingCommand.ZOOM_RESET]: () => {
      uiService.set('zoom', 1);
    },
    [KeyBindingCommand.ZOOM_FIT]: async () => {
      uiService.set('zoom', await uiService.calcZoom());
    },
    [KeyBindingCommand.MOVE_UP_1]: () => {
      editorService.move(0, -1);
    },
    [KeyBindingCommand.MOVE_DOWN_1]: () => {
      editorService.move(0, 1);
    },
    [KeyBindingCommand.MOVE_LEFT_1]: () => {
      editorService.move(-1, 0);
    },
    [KeyBindingCommand.MOVE_RIGHT_1]: () => {
      editorService.move(1, 0);
    },
    [KeyBindingCommand.MOVE_UP_10]: () => {
      editorService.move(0, -10);
    },
    [KeyBindingCommand.MOVE_DOWN_10]: () => {
      editorService.move(0, 10);
    },
    [KeyBindingCommand.MOVE_LEFT_10]: () => {
      editorService.move(-10, 0);
    },
    [KeyBindingCommand.MOVE_RIGHT_10]: () => {
      editorService.move(10, 0);
    },
    [KeyBindingCommand.SWITCH_NODE]: () => {
      editorService.selectNextNode();
    },
  };

  public registerCommand(command: string, handler: (e: KeyboardEvent) => void | Promise<void>) {
    this.commands[command] = handler;
  }

  /**
   * @deprecated
   */
  public registeCommand(command: string, handler: (e: KeyboardEvent) => void | Promise<void>) {
    this.registerCommand(command, handler);
  }

  public unregisterCommand(command: string) {
    delete this.commands[command];
  }

  /**
   * @deprecated
   */
  public unregisteCommand(command: string) {
    this.unregisterCommand(command);
  }

  public registerEl(name: string, el?: HTMLElement) {
    if (name !== 'global' && !el) {
      throw new Error('只有name为global可以不传el');
    }

    // 同名 controller 必须先销毁：旧元素上的监听不能残留，绑定状态也要重置，否则新 controller 上不会重新绑定
    this.unregisterEl(name);

    this.controllers.set(name, new KeyController(el));
    this.bind(name);
  }

  /**
   * @deprecated
   */
  public registeEl(name: string, el?: HTMLElement) {
    this.registerEl(name, el);
  }

  public unregisterEl(name: string) {
    this.controllers.get(name)?.destroy();
    this.controllers.delete(name);
    // 只能重置自己的绑定状态，其它容器的 controller 仍然存活，重置后会被重复绑定
    this.bindingList.forEach((item) => {
      if (item.type === name) {
        item.bound = false;
      }
    });
  }

  /**
   * @deprecated
   */
  public unregisteEl(name: string) {
    this.unregisterEl(name);
  }

  public register(maps: KeyBindingItem[]) {
    for (const keybindingItem of maps) {
      const { command, keybinding, when, allowInEditable } = keybindingItem;

      for (const [type = '', eventType = 'keydown'] of when) {
        const cacheItem: KeyBindingCacheItem = { type, command, keybinding, eventType, bound: false, allowInEditable };

        // keybinding 可能是数组，需要按值比较，否则每次传入新数组都会被当成新条目重复绑定
        if (
          this.bindingList.find(
            (item) =>
              item.command === command &&
              item.eventType === eventType &&
              item.type === type &&
              JSON.stringify(item.keybinding) === JSON.stringify(keybinding),
          )
        ) {
          continue;
        }

        this.bindingList.push(cacheItem);
      }
    }

    this.bind();
  }

  /**
   * @deprecated
   */
  public registe(map: KeyBindingItem[]) {
    this.register(map);
  }

  public reset() {
    this.controllers.forEach((keycon) => {
      keycon.destroy();
    });
    this.controllers.clear();
    this.bindingList = [];
  }

  public destroy() {
    this.reset();
  }

  private bind(name?: string) {
    for (const item of this.bindingList) {
      const { type, eventType, command, keybinding, bound, allowInEditable } = item;

      if (name && name !== type) {
        continue;
      }

      if (bound) {
        continue;
      }

      const keycon = this.controllers.get(type);
      if (!keycon) {
        continue;
      }

      const keysList = this.getKeyconKeys(keybinding);
      if (!keysList.length) {
        continue;
      }

      const handler = (e: KeyControllerEvent) => {
        const commandHandler = this.commands[command];
        // 命令不存在时不拦截默认行为，否则命令注销后按键仍然被吞掉
        if (!commandHandler || (!allowInEditable && isEditableTarget(e.inputEvent.target))) {
          return;
        }

        e.inputEvent.preventDefault();

        commandHandler(e.inputEvent);
      };
      keysList.forEach((keys) => {
        keycon[eventType](keys, handler);
      });

      item.bound = true;
    }
  }

  private getKeyconKeys(keybinding: string | string[] = '') {
    const splitKey = (key: string) => key.split('+').map((k) => (k === 'ctrl' ? this.ctrlKey : k));

    const keys = Array.isArray(keybinding) ? keybinding : [keybinding];

    // 没有配置按键的条目不绑定，避免退化成监听该容器的所有按键
    return keys.filter(Boolean).map(splitKey);
  }
}

export type KeybindingService = Keybinding;

export default new Keybinding();
