<template>
  <div
    ref="target"
    class="m-editor-layout"
    :style="`min-width: ${props.minCenter + props.minLeft + props.minRight + splitsWidth}px`"
  >
    <template v-if="hasLeft && $slots.left">
      <div
        class="m-editor-layout-left"
        :class="[leftClass, { 'm-editor-layout-column-hidden': props.left === 0 }]"
        :style="{ width: `${left}px` }"
      >
        <slot name="left"></slot>
      </div>
      <Resizer
        v-show="props.left !== 0"
        :class="{ 'is-at-limit': leftAtLimit || centerAtLimit }"
        @change="changeLeft"
        @reset="emit('reset', 'left')"
      ></Resizer>
    </template>

    <template v-for="split in splits" :key="split.key">
      <div class="m-editor-layout-split" :style="{ width: `${split.width}px` }">
        <slot name="split" :column-key="split.key"></slot>
      </div>
      <Resizer
        :class="{ 'is-at-limit': split.width <= props.minSplit || splitsWidth >= maxSplitsWidth }"
        @change="changeSplit(split.key, $event)"
        @reset="emit('reset', { splitKey: split.key })"
      ></Resizer>
    </template>

    <div ref="centerColumn" class="m-editor-layout-center" :class="centerClass" :style="`width: ${center}px`">
      <slot name="center"></slot>
    </div>

    <template v-if="hasRight && $slots.right">
      <Resizer
        v-show="props.right !== 0"
        :class="{ 'is-at-limit': rightAtLimit || centerAtLimit }"
        @change="changeRight"
        @reset="emit('reset', 'right')"
      ></Resizer>
      <div
        class="m-editor-layout-right"
        :class="[rightClass, { 'm-editor-layout-column-hidden': props.right === 0 }]"
        :style="{ width: `${right}px` }"
      >
        <slot name="right"></slot>
      </div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, watchEffect } from 'vue';
import type { OnDrag } from 'gesto';

import Resizer from './Resizer.vue';

defineOptions({
  name: 'MEditorSplitView',
});

const emit = defineEmits(['update:left', 'change', 'update:right', 'update:splits', 'reset']);

const props = withDefaults(
  defineProps<{
    width?: number;
    left?: number;
    right?: number;
    minLeft?: number;
    minRight?: number;
    minCenter?: number;
    leftClass?: string;
    rightClass?: string;
    centerClass?: string;
    /** 左栏之后、画布之前插入的拆分列 */
    splits?: { key: string; width: number }[];
    minSplit?: number;
  }>(),
  {
    minLeft: 1,
    minRight: 1,
    minCenter: 5,
    minSplit: 1,
    splits: () => [],
  },
);

const el = useTemplateRef<HTMLElement>('target');
// 键名不能与 center（中间列宽度）同名，否则字符串 ref 会覆盖 setupState.center
const centerEl = useTemplateRef<HTMLElement>('centerColumn');

const hasLeft = computed(() => typeof props.left !== 'undefined');
const hasRight = computed(() => typeof props.right !== 'undefined');
const center = ref(0);

// 分隔条已到极限（列自身最小宽度，或画布被压到最小宽度），拖拽期间高亮提示继续拖动无效
const leftAtLimit = computed(() => typeof props.left === 'number' && props.left <= props.minLeft);
const rightAtLimit = computed(() => typeof props.right === 'number' && props.right <= props.minRight);
const centerAtLimit = computed(() => center.value <= props.minCenter);

const splits = computed(() => props.splits);
const splitsWidth = computed(() => splits.value.reduce((total, split) => total + split.width, 0));

let clientWidth = 0;

// 拆分列总宽上限：容器宽度扣掉左栏 / 画布 / 右栏各自的最小宽度。
// 超出就会把右栏（属性配置面板）挤出可视区域，要滚很远才看得到。
const maxSplitsWidth = ref(0);

const syncMaxSplitsWidth = () => {
  maxSplitsWidth.value = Math.max(clientWidth - props.minLeft - props.minCenter - props.minRight, 0);
};

const getCenterWidth = (l = 0, r = 0) => {
  // 拆分列的宽度由各自的 Resizer 决定，不参与中间列的压缩计算
  const availableWidth = clientWidth - splitsWidth.value;

  let right = r > 0 ? r : 0;
  let left = l > 0 ? l : 0;
  let center = availableWidth - left - right;

  if (center < props.minCenter) {
    // 画布不足最小宽度时依次向右栏、左栏借宽度，两栏都不低于各自最小宽度；
    // 借不到的部分不再压缩任何列，总宽超出容器由根节点 min-width 兜底（与 VS Code SplitView 一致），
    // 否则会算出负宽度写进 columnWidth，浮窗等依赖列宽的地方跟着失效
    let diff = props.minCenter - center;

    center = props.minCenter;

    const rightBorrow = Math.min(diff, Math.max(right - props.minRight, 0));
    right -= rightBorrow;
    diff -= rightBorrow;

    const leftBorrow = Math.min(diff, Math.max(left - props.minLeft, 0));
    left -= leftBorrow;
  }

  return {
    center,
    left,
    right,
  };
};

const widthChange = (width: number) => {
  if (width <= 0) {
    return;
  }

  clientWidth = width;
  syncMaxSplitsWidth();

  let left = props.left ?? props.minLeft ?? 0;
  let right = props.right ?? props.minRight ?? 0;

  if (left > clientWidth) {
    left = clientWidth / 3;
  }

  if (right > clientWidth) {
    right = clientWidth / 3;
  }

  const columnWidth = getCenterWidth(left, right);

  center.value = columnWidth.center;

  emit('change', columnWidth);
};

if (typeof props.width !== 'number') {
  const resizerObserver = new ResizeObserver((entries) => {
    for (const { contentRect } of entries) {
      widthChange(contentRect.width);
    }
  });

  onMounted(() => {
    if (el.value) {
      resizerObserver.observe(el.value);
    }
  });

  onBeforeUnmount(() => {
    resizerObserver.disconnect();
  });

  // 未传 width 时容器尺寸变化才触发重算，拆分列增删/调宽与外部改列宽（双击复位）需要额外触发一次
  watch([splitsWidth, () => props.left, () => props.right], () => {
    widthChange(clientWidth);
  });
} else {
  watchEffect(() => {
    if (typeof props.width === 'number') widthChange(props.width);
  });
}

const changeLeft = ({ deltaX }: OnDrag) => {
  if (typeof props.left === 'undefined') return;
  let left = Math.max(props.left + deltaX, props.minLeft) || 0;
  emit('update:left', left);

  if (clientWidth - splitsWidth.value - left - (props.right || 0) <= 0) {
    left = props.left;
  }

  const columnWidth = getCenterWidth(left, props.right || 0);

  center.value = columnWidth.center;

  emit('change', {
    left: columnWidth.left,
    center: center.value,
    right: columnWidth.right,
  });
};

const changeRight = ({ deltaX }: OnDrag) => {
  if (typeof props.right === 'undefined') return;
  let right = Math.max(props.right - deltaX, props.minRight) || 0;
  emit('update:right', right);

  if (clientWidth - splitsWidth.value - (props.left || 0) - right <= 0) {
    right = props.right;
  }

  const columnWidth = getCenterWidth(props.left, right);

  center.value = columnWidth.center;

  emit('change', {
    left: columnWidth.left,
    center: center.value,
    right: columnWidth.right,
  });
};

const changeSplit = (key: string, { deltaX }: OnDrag) => {
  const index = splits.value.findIndex((split) => split.key === key);
  if (index === -1) return;

  // 单列宽度受总宽上限约束：其余拆分列占掉的宽度要扣掉，且不低于单列最小宽度；
  // 已超出上限（容器过窄）时只允许继续缩小，避免拖拽时宽度直接跳到 minSplit
  const currentWidth = splits.value[index].width;
  const others = splitsWidth.value - currentWidth;
  const maxWidth = maxSplitsWidth.value - others;
  const next = Math.max(currentWidth + deltaX, props.minSplit);
  const width = deltaX > 0 ? Math.min(next, Math.max(maxWidth, currentWidth)) : next;

  emit(
    'update:splits',
    splits.value.map((split, i) => (i === index ? { ...split, width } : split)),
  );
};

defineExpose({
  // 暴露中间列元素，供外部实测画布列位置（NavMenu 对齐菜单中心）
  centerEl,
  updateWidth() {
    clientWidth = props.width ?? el.value?.clientWidth ?? clientWidth;

    if (clientWidth <= 0) {
      return;
    }

    syncMaxSplitsWidth();

    const columnWidth = getCenterWidth(props.left, props.right);

    center.value = columnWidth.center;

    emit('change', {
      left: columnWidth.left,
      center: columnWidth.center,
      right: columnWidth.right,
    });
  },
});
</script>
