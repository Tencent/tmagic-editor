<template>
  <span
    ref="target"
    class="m-editor-resizer"
    :class="{ 'm-editor-resizer-dragging': isDragging }"
    @dblclick="emit('reset')"
  >
    <slot></slot>
  </span>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import type { OnDrag } from 'gesto';

import { useGetSo } from '@editor/hooks/use-getso';

defineOptions({
  name: 'MEditorResizer',
});

const emit = defineEmits<{
  change: [e: OnDrag];
  /** 双击分隔条，宿主据此把对应列恢复成默认宽度 */
  reset: [];
}>();

const targetEl = useTemplateRef<HTMLSpanElement>('target');
const { isDragging } = useGetSo(targetEl, emit);
</script>
