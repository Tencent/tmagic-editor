<template>
  <div
    class="m-editor-sidebar-header-item"
    :draggable="config.draggable ?? true"
    :class="{ 'is-active': active }"
    :style="config.tabStyle || {}"
    @click="emit('click', config, index)"
    @contextmenu.prevent="contextMenuHandler"
    @dragstart="emit('dragstart', $event)"
    @dragend="emit('dragend', config.$key, $event)"
  >
    <MIcon v-if="config.icon" :icon="config.icon"></MIcon>
    <div v-if="config.text" class="magic-editor-tab-panel-title">{{ config.text }}</div>
    <Teleport to="body">
      <ContentMenu v-if="menuVisible" ref="menu" :menu-data="menuData" @hide="menuVisible = false" />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';

import ContentMenu from '@editor/components/ContentMenu.vue';
import MIcon from '@editor/components/Icon.vue';
import type { MenuButton, MenuComponent, SideComponent } from '@editor/type';

defineOptions({
  name: 'MEditorSidebarHeaderItem',
});

const props = defineProps<{
  config: SideComponent;
  index: number;
  active: boolean;
  splitDisabled: boolean;
}>();

const emit = defineEmits<{
  click: [config: SideComponent, index: number];
  dragstart: [event: DragEvent];
  dragend: [key: string, event: DragEvent];
  'float-box': [key: string, left: number];
  split: [key: string];
}>();

const menuVisible = ref(false);
const menuLeft = ref(0);
const menu = useTemplateRef<InstanceType<typeof ContentMenu>>('menu');

const menuData = computed<(MenuButton | MenuComponent)[]>(() => {
  // draggable=false 的面板不允许离开 tab，右键菜单的浮动/拆分也一并禁用
  const draggable = props.config.draggable !== false;

  return [
    {
      type: 'button',
      text: '浮动弹窗',
      disabled: !draggable,
      handler: () => {
        emit('float-box', props.config.$key, menuLeft.value);
      },
    },
    {
      type: 'button',
      text: '向右拆分',
      disabled: !draggable || props.splitDisabled,
      handler: () => {
        emit('split', props.config.$key);
      },
    },
  ];
});

const contextMenuHandler = (event: MouseEvent) => {
  menuLeft.value = event.clientX;
  menuVisible.value = true;
  nextTick(() => {
    menu.value?.show(event);
  });
};
</script>
