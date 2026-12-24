<template>
  <Teleport to="body" :disabled="docked" v-if="visible || docked">
    <div
      ref="target"
      :class="[
        'm-editor-float-box',
        themeClass,
        { 'm-editor-float-box--docked': docked, 'm-editor-float-box--inline': docked && !visible },
      ]"
      v-bind="$attrs"
      :style="rootStyle"
      @mousedown="nextZIndex"
    >
      <div ref="title" class="m-editor-float-box-title">
        <slot name="title">
          <span>{{ title }}</span>
        </slot>
        <div>
          <TMagicButton link size="small" @click="closeHandler"><MIcon :icon="Close"></MIcon></TMagicButton>
        </div>
      </div>
      <div class="m-editor-float-box-body" :style="computedBodyStyle">
        <slot name="body"></slot>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts">
// moveable 控制层都挂在 body 上，默认 z-index 均为 3000。多个浮窗同时存在时，
// 后创建的控制层会盖住其它浮窗的边缘命中区，导致边缘拖不动或缩放到了别的窗口上。
// 只把当前浮窗的控制层抬高一档（+1），拖拽遮罩再高一层（+2），故同一时刻只有一层可命中。
const CONTROL_BOX_CLASS = 'm-editor-floating-box-moveable';
const CONTROL_BOX_Z_INDEX = 3000;
const ACTIVE_CONTROL_BOX_Z_INDEX = 3001;
const DRAG_MASK_Z_INDEX = 3002;

// defineModel 会把该类型带进组件声明，须定义在普通 <script> 的模块顶层，
// 放在 <script setup> 内会成为 setup() 局部类型，vue-tsc 生成 dts 时报 TS4025。
interface Position {
  left: number;
  top: number;
}

// 当前可命中的控制层必须跨实例共享。<script setup> 顶层变量会被编译进 setup()，
// 每个浮窗实例各有一份，放在那里就无法把上一个浮窗的控制层降回去。
let activeControlBox: HTMLElement | null = null;

const activateControlBox = (controlBox?: HTMLElement | null) => {
  if (!controlBox || controlBox === activeControlBox) {
    return;
  }

  if (activeControlBox) {
    activeControlBox.style.pointerEvents = 'none';
    activeControlBox.style.zIndex = `${CONTROL_BOX_Z_INDEX}`;
  }

  activeControlBox = controlBox;
  controlBox.style.pointerEvents = 'none';
  controlBox.style.zIndex = `${ACTIVE_CONTROL_BOX_Z_INDEX}`;
  // pointer-events 会继承，容器 none 后须把边缘/控制点显式恢复，否则缩放拖不动
  controlBox.querySelectorAll<HTMLElement>('.moveable-line, .moveable-control').forEach((el) => {
    el.style.pointerEvents = 'auto';
  });
};

const deactivateControlBox = (controlBox?: HTMLElement | null) => {
  if (controlBox && controlBox === activeControlBox) {
    activeControlBox = null;
  }
};
</script>

<script setup lang="ts">
import { computed, type CSSProperties, nextTick, onBeforeUnmount, provide, ref, useTemplateRef, watch } from 'vue';
import { Close } from '@element-plus/icons-vue';
import VanillaMoveable from 'moveable';

import { TMagicButton, useThemeClass, useZIndex } from '@tmagic/design';

import MIcon from '@editor/components/Icon.vue';

const LINE_PADDING = 10;
const RESIZING_CLASS = 'm-editor-floating-box-moveable--resizing';

const width = defineModel<number>('width', { default: 0 });
const height = defineModel<number>('height', { default: 0 });
const visible = defineModel<boolean>('visible', { default: false });
const position = defineModel<Position>('position', { default: () => ({ left: 0, top: 0 }) });

// 拖拽/缩放期间几何每帧都在变，父组件据此暂停写缓存，结束时统一落盘一次
const emit = defineEmits<{
  moveStart: [];
  moveEnd: [];
}>();

const props = withDefaults(
  defineProps<{
    title?: string;
    bodyStyle?: CSSProperties;
    /** 浮窗初始样式，会与内部计算样式合并，外部传入优先 */
    initialStyle?: CSSProperties;
    /** 用于约束浮窗 left 的容器宽度，传入时按宽度收敛 left，避免超出右边界；默认取视窗宽度 */
    frameworkWidth?: number;
    /** 停靠模式：节点常驻原 DOM 树，visible 只切换内联/浮动样式，用于保住内部 iframe 状态 */
    docked?: boolean;
    beforeClose?: (_done: (_cancel?: boolean) => void) => void;
  }>(),
  {
    title: '',
    initialStyle: () => ({}),
    frameworkWidth: 0,
  },
);

const targetEl = useTemplateRef<HTMLDivElement>('target');
const titleEl = useTemplateRef<HTMLDivElement>('title');

/**
 * 主题修饰类（来自最近的 `<MEditor>` / `<MForm>` 祖先 provide）。
 * 挂在浮窗根节点上，让主题级 CSS 变量在 Teleport 出去后也能命中。
 */
const themeClass = useThemeClass();

const zIndex = useZIndex();
const curZIndex = ref<number>(0);

const titleHeight = ref(0);
const bodyHeight = computed(() => {
  if (height.value) {
    return height.value - titleHeight.value;
  }

  if (targetEl.value) {
    return targetEl.value.clientHeight - titleHeight.value;
  }

  return 'auto';
});

const style = computed(() => {
  if (props.docked && !visible.value) return {};

  let { left } = position.value;
  const frameworkWidth = props.frameworkWidth || globalThis.window?.innerWidth || 0;
  if (width.value && frameworkWidth) {
    left = left + width.value > frameworkWidth ? frameworkWidth - width.value : left;
  }

  return {
    left: `${left}px`,
    top: `${position.value.top}px`,
    width: width.value ? `${width.value}px` : 'auto',
    height: height.value ? `${height.value}px` : 'auto',
    ...props.initialStyle,
  };
});

const rootStyle = computed(() => ({
  ...style.value,
  zIndex: visible.value ? curZIndex.value : 'auto',
}));

const computedBodyStyle = computed(() =>
  props.docked && !visible.value ? props.bodyStyle : { height: `${bodyHeight.value}px`, ...props.bodyStyle },
);

let moveable: VanillaMoveable | null = null;

// 拖拽/缩放时用于覆盖 iframe 的遮罩，防止鼠标进入 iframe 区域后事件被 iframe 吞掉导致拖拽丢失
let dragMask: HTMLDivElement | null = null;
let dragMaskVisible = false;

// 交互（拖拽/缩放）是否进行中。父组件据此暂停写缓存，结束时统一落盘一次
let interacting = false;

const startInteraction = () => {
  if (interacting) {
    return;
  }
  interacting = true;
  emit('moveStart');
};

const endInteraction = () => {
  if (!interacting) {
    return;
  }
  interacting = false;
  emit('moveEnd');
};

// 兜底：正常情况下遮罩由 moveable 的 dragEnd/resizeEnd 移除；但某些极端场景
// （拖拽中鼠标移出窗口后松开、alt-tab 切走窗口失焦、标签页被隐藏等）结束事件不会触发，
// 会导致全屏透明遮罩残留、整个编辑器无法点击。这里挂全局 pointerup/blur/visibilitychange 强制收尾。
// 兜底只收遮罩与交互状态，不同步几何：pointerup 在捕获阶段先于 moveable 的 dragEnd 触发，
// 几何统一由 moveEndHandler 同步。此时结束交互不会丢最终位置——父组件恢复监听后，
// dragEnd 同步出的新几何仍会触发落盘。
const abortInteraction = () => {
  hideDragMask();
  endInteraction();
};

const bindDragMaskSafety = () => {
  globalThis.window?.addEventListener('pointerup', abortInteraction, true);
  globalThis.window?.addEventListener('blur', abortInteraction);
  globalThis.document?.addEventListener('visibilitychange', abortInteraction);
};

const unbindDragMaskSafety = () => {
  globalThis.window?.removeEventListener('pointerup', abortInteraction, true);
  globalThis.window?.removeEventListener('blur', abortInteraction);
  globalThis.document?.removeEventListener('visibilitychange', abortInteraction);
};

const showDragMask = () => {
  if (dragMaskVisible) {
    return;
  }
  if (!dragMask) {
    dragMask = globalThis.document.createElement('div');
    dragMask.className = 'm-editor-float-box-drag-mask';
  }
  globalThis.document.body.appendChild(dragMask);
  dragMaskVisible = true;
  bindDragMaskSafety();
  startInteraction();

  dragMask.style.zIndex = `${DRAG_MASK_Z_INDEX}`;
};

const hideDragMask = () => {
  unbindDragMaskSafety();
  dragMask?.parentNode?.removeChild(dragMask);
  dragMaskVisible = false;
};

// 控制层统一挂在 body 上，容器铺满视口。容器本身保持 pointer-events: none，
// 只有边缘线与控制点可命中，浮窗内部的点击、滚动和输入才能穿透。
const activateCurrentControlBox = () => {
  activateControlBox(moveable?.getControlBoxElement());
};

// 控制层不在浮窗的 DOM 子树里，mousedown 不会冒泡到浮窗根节点，
// 故在捕获阶段按鼠标所在浮窗切换可命中的控制层。
// 边缘命中区（linePadding）有一半在浮窗外侧，从外侧靠近时事件目标不是浮窗，
// 需按指针坐标判断，否则鼠标不经过浮窗内部就拖不到边缘。
const onPointerMove = (e: PointerEvent) => {
  const target = targetEl.value;
  if (!target) {
    return;
  }

  const box = (e.target as Element | null)?.closest?.('.m-editor-float-box');
  if (box && box !== target) {
    return;
  }

  if (box === target) {
    activateCurrentControlBox();
    return;
  }

  const rect = target.getBoundingClientRect();
  if (
    e.clientX >= rect.left - LINE_PADDING &&
    e.clientX <= rect.right + LINE_PADDING &&
    e.clientY >= rect.top - LINE_PADDING &&
    e.clientY <= rect.bottom + LINE_PADDING
  ) {
    activateCurrentControlBox();
  }
};

// 拖拽/缩放结束后把 transform 折算回 position/size（与 frameworkRect 同为视口坐标），
// 否则刷新或重新渲染后会回到拖动前的位置。
const syncTargetRect = () => {
  const target = targetEl.value;
  if (!target) {
    return;
  }

  const rect = target.getBoundingClientRect();
  if (rect.left !== position.value.left || rect.top !== position.value.top) {
    position.value = { left: rect.left, top: rect.top };
  }

  // clientWidth/Height 不含边框，避免每次按含边框的 rect 覆写模型时逐次放大 2px
  width.value = target.clientWidth || rect.width;
  height.value = target.clientHeight || rect.height;

  nextTick(() => {
    target.style.transform = '';
    moveable?.updateRect();
  });
};

// 先同步几何再结束交互：moveEnd 时父组件才落盘，顺序反了会存进拖动前的位置
const moveEndHandler = () => {
  moveable?.getControlBoxElement()?.classList.remove(RESIZING_CLASS);
  syncTargetRect();
  hideDragMask();
  endInteraction();
};

const initMoveable = () => {
  moveable = new VanillaMoveable(globalThis.document.body, {
    className: CONTROL_BOX_CLASS,
    target: targetEl.value,
    draggable: true,
    resizable: true,
    edge: true,
    keepRatio: false,
    origin: false,
    snappable: true,
    dragTarget: titleEl.value,
    dragTargetSelf: false,
    linePadding: LINE_PADDING,
    controlPadding: LINE_PADDING,
    bounds: { left: 0, top: 0, right: 0, bottom: 0, position: 'css' },
  });

  activateCurrentControlBox();

  // 缩放时 mousedown 落在控制层上，不会触发浮窗根节点的 @mousedown，需在此抬起浮窗层级
  moveable.on('resizeStart', () => {
    curZIndex.value = zIndex.nextZIndex();
    activateCurrentControlBox();
  });

  // 仅在真正发生拖拽/缩放位移时插入遮罩：moveable 的 dragStart/resizeStart 在 mousedown 时即触发，
  // 若此时就盖遮罩，会盖住浮窗本身导致 mouseup 落在遮罩上、关闭按钮的 click 无法触发（点击关闭不了）。
  // 改为在 drag/resize（实际位移）时才显示，纯点击不再触发遮罩。
  moveable.on('drag', showDragMask);
  moveable.on('resizeEnd', moveEndHandler);
  moveable.on('dragEnd', moveEndHandler);

  moveable.on('drag', (e) => {
    e.target.style.transform = e.transform;
  });

  moveable.on('resize', (e) => {
    showDragMask();
    // moveable 每次缩放都会重写控制层 className，resizeStart 里加的类会被冲掉，故在这里补上，
    // 缩放期间才能看到边框与控制点（高亮反馈）
    moveable?.getControlBoxElement()?.classList.add(RESIZING_CLASS);
    width.value = e.width;
    height.value = e.height;
    e.target.style.width = `${e.width}px`;
    e.target.style.height = `${e.height}px`;
    e.target.style.transform = e.drag.transform;
  });

  globalThis.document.removeEventListener('pointermove', onPointerMove, true);
  globalThis.document.addEventListener('pointermove', onPointerMove, true);
};

const destroyMoveable = () => {
  // 交互中关闭/卸载浮窗也要结束交互，否则父组件会一直停在「暂停落盘」状态
  abortInteraction();
  globalThis.document.removeEventListener('pointermove', onPointerMove, true);
  deactivateControlBox(moveable?.getControlBoxElement());
  moveable?.destroy();
  moveable = null;
};

watch(
  visible,
  async (visible) => {
    if (visible) {
      await nextTick();
      curZIndex.value = zIndex.nextZIndex();

      const target = targetEl.value;
      if (target) {
        const rect = target.getBoundingClientRect();
        // clientWidth/Height 不含边框，避免每次按含边框的 rect 覆写模型时逐次放大 2px
        width.value = target.clientWidth || rect.width;
        height.value = target.clientHeight || rect.height;
        initMoveable();
      }

      if (titleEl.value) {
        const titleRect = titleEl.value.getBoundingClientRect();
        titleHeight.value = titleRect.height;
      }
    } else {
      destroyMoveable();
    }
  },
  {
    immediate: true,
  },
);

// 外部（缓存收敛、父组件）改变几何后，moveable 的控制层仍停留在旧 rect 上，边缘命中区会错位
watch(
  () => [position.value.left, position.value.top, width.value, height.value],
  () => {
    if (moveable && !moveable.isDragging()) {
      moveable.updateRect();
    }
  },
  { flush: 'post' },
);

onBeforeUnmount(() => {
  destroyMoveable();
});

const hide = (cancel?: boolean) => {
  if (cancel !== false) {
    visible.value = false;
  }
};

const closeHandler = () => {
  if (typeof props.beforeClose === 'function') {
    props.beforeClose(hide);
  } else {
    hide();
  }
};

const nextZIndex = () => {
  if (!visible.value) return;
  curZIndex.value = zIndex.nextZIndex();
};

provide('parentFloating', targetEl);

defineExpose({
  bodyHeight,
  target: targetEl,
  titleEl,
});
</script>
