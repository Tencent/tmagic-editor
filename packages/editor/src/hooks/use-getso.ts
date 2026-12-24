import { onBeforeUnmount, onMounted, ref, type ShallowRef } from 'vue';
import Gesto, { type OnDrag } from 'gesto';

const DRAG_MASK_CLASS = 'm-editor-resizer-drag-mask';

// 拖拽期间盖一层全屏透明遮罩：鼠标进入画布 iframe 后事件会被 iframe 吞掉，拖拽会中断。
// 同一时刻只会有一个分隔条在拖拽，故遮罩用模块级单例，不需要按实例计数。
let dragMask: HTMLDivElement | null = null;
// blur/visibilitychange 下 gesto 默认不会自行结束拖拽，兜底时需一并终止当前拖拽
let stopCurrentDrag: (() => void) | null = null;

// 兜底：拖拽中鼠标移出窗口后松开、alt-tab 切走窗口等场景下 gesto 的 dragEnd 不会触发，
// 残留的全屏遮罩会让整个编辑器点不动，故挂全局事件强制收尾。
const bindDragMaskSafety = () => {
  globalThis.window?.addEventListener('pointerup', hideDragMask, true);
  globalThis.window?.addEventListener('blur', abortDragMask);
  globalThis.document?.addEventListener('visibilitychange', abortDragMask);
};

const unbindDragMaskSafety = () => {
  globalThis.window?.removeEventListener('pointerup', hideDragMask, true);
  globalThis.window?.removeEventListener('blur', abortDragMask);
  globalThis.document?.removeEventListener('visibilitychange', abortDragMask);
};

const showDragMask = (stop: () => void) => {
  stopCurrentDrag = stop;
  if (dragMask?.parentNode) return;

  if (!dragMask) {
    dragMask = globalThis.document.createElement('div');
    dragMask.className = DRAG_MASK_CLASS;
  }
  globalThis.document.body.appendChild(dragMask);
  bindDragMaskSafety();
};

function hideDragMask() {
  unbindDragMaskSafety();
  dragMask?.parentNode?.removeChild(dragMask);
}

// pointerup 场景下 gesto 会自行触发 dragEnd，只收遮罩；失焦/页面隐藏时 gesto 不会收尾，需主动停止拖拽
function abortDragMask() {
  const stop = stopCurrentDrag;
  stopCurrentDrag = null;
  hideDragMask();
  stop?.();
}

export const useGetSo = (target: ShallowRef<HTMLElement | null>, emit: (evt: 'change', e: OnDrag<Gesto>) => void) => {
  let getso: Gesto;
  const isDragging = ref(false);

  const stopDragging = () => {
    getso?.stop();
    isDragging.value = false;
  };

  onMounted(() => {
    if (!target.value) return;
    getso = new Gesto(target.value, {
      container: window,
      pinchOutside: true,
    })
      .on('drag', (e) => {
        if (!target.value) return;

        // 首次真实位移才挂遮罩：dragStart 在 mousedown 时即触发，此时挂遮罩会吞掉 mouseup，
        // 导致 Resizer 的 dblclick（双击复位）等点击事件收不到
        showDragMask(stopDragging);
        emit('change', e);
      })
      .on('dragStart', () => {
        isDragging.value = true;
      })
      .on('dragEnd', () => {
        isDragging.value = false;
        hideDragMask();
      });
  });

  onBeforeUnmount(() => {
    getso?.unset();
    isDragging.value = false;
    hideDragMask();
  });

  return {
    isDragging,
  };
};
