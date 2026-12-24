<template>
  <div class="m-editor-sidebar" v-if="data.type === 'tabs' && data.items.length">
    <div class="m-editor-sidebar-header" v-show="sideBarItems.some((item) => !outKeys.includes(item.$key))">
      <SidebarHeaderItem
        v-for="(config, index) in sideBarItems"
        v-show="!floatBoxStates[config.$key]?.status && !isSplit(config.$key)"
        :key="config.$key ?? index"
        :config="config"
        :index="index"
        :active="activeTabName === config.text"
        :split-disabled="isSplitDisabled(config.$key)"
        @click="headerItemClickHandler"
        @dragstart="dragstartHandler"
        @dragend="dragendHandler"
        @float-box="openFloatBox"
        @split="split"
      />
    </div>
    <SidebarPanel
      v-for="(config, index) in sideBarItems"
      :key="config.$key ?? index"
      :config="config"
      :index="index"
      :active-tab-name="activeTabName"
      :state="floatBoxStates[config.$key]"
      :split-el="splitEls?.[config.$key]"
      :split="isSplit(config.$key)"
      :collecting="collecting"
      :float-box-width="floatBoxWidth"
      :framework-width="frameworkWidth"
      @update:visible="floatBoxStates[config.$key].status = $event"
      @update:height="floatBoxStates[config.$key].height = $event"
      @update:width="floatBoxStates[config.$key].width = $event"
      @update:position="Object.assign(floatBoxStates[config.$key], $event)"
      @move-start="moveStartHandler"
      @move-end="moveEndHandler"
      @close-split="closeSplit"
    >
      <template #component-list="{ componentGroupList }">
        <slot name="component-list" :component-group-list="componentGroupList"></slot>
      </template>
      <template #component-list-panel-header>
        <slot name="component-list-panel-header"></slot>
      </template>
      <template #component-list-item="{ component }">
        <slot name="component-list-item" :component="component"></slot>
      </template>
      <template #layer-panel-header>
        <slot name="layer-panel-header"></slot>
      </template>
      <template #code-block-panel-header>
        <slot name="code-block-panel-header"></slot>
      </template>
      <template #code-block-panel-tool="{ id, data }">
        <slot name="code-block-panel-tool" :id="id" :data="data"></slot>
      </template>
      <template #code-block-panel-search>
        <slot name="code-block-panel-search"></slot>
      </template>
      <template #layer-node-content="{ data: nodeData }">
        <slot name="layer-node-content" :data="nodeData"></slot>
      </template>
      <template #layer-node-label="{ data: nodeData }">
        <slot name="layer-node-label" :data="nodeData"></slot>
      </template>
      <template #layer-node-tool="{ data: nodeData }">
        <slot name="layer-node-tool" :data="nodeData"></slot>
      </template>
      <template #data-source-panel-tool="{ data }">
        <slot name="data-source-panel-tool" :data="data"></slot>
      </template>
      <template #data-source-panel-search>
        <slot name="data-source-panel-search"></slot>
      </template>
    </SidebarPanel>
    <div class="m-editor-sidebar-tips" v-if="tipsBarVisible && collecting && taskLength > 0">
      <span>依赖收集中(剩余任务：{{ taskLength }})</span>
      <MIcon :icon="Close" class="close-icon" @click.stop="tipsBarVisible = false"></MIcon>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue';
import { Box, Close, Coin, EditPen, Finished } from '@element-plus/icons-vue';

import MIcon from '@editor/components/Icon.vue';
import { useEditorContentHeight } from '@editor/hooks/use-editor-content-height';
import { useFloatBox } from '@editor/hooks/use-float-box';
import { useServices } from '@editor/hooks/use-services';
import { useSideBarActiveTab } from '@editor/hooks/use-side-bar-active-tab';
import { useSideBarSplit } from '@editor/hooks/use-side-bar-split';
import {
  type CanDropInFunction,
  ColumnLayout,
  CustomContentMenuFunction,
  type IsExpandableFunction,
  type MenuButton,
  type MenuComponent,
  type SideBarData,
  type SidebarSlots,
  type SideComponent,
  type SideItem,
  SideItemKey,
  type TreeNodeData,
} from '@editor/type';

import CodeBlockListPanel from './code-block/CodeBlockListPanel.vue';
import DataSourceListPanel from './data-source/DataSourceListPanel.vue';
import LayerPanel from './layer/LayerPanel.vue';
import ComponentListPanel from './ComponentListPanel.vue';
import SidebarHeaderItem from './SidebarHeaderItem.vue';
import SidebarPanel from './SidebarPanel.vue';

defineSlots<SidebarSlots>();

defineOptions({
  name: 'MEditorSidebar',
});

const emit = defineEmits<{
  'layer-node-dblclick': [event: MouseEvent, data: TreeNodeData];
}>();

const props = withDefaults(
  defineProps<{
    data?: SideBarData;
    layerContentMenu: (MenuButton | MenuComponent)[];
    indent?: number;
    nextLevelIndentIncrement?: number;
    customContentMenu: CustomContentMenuFunction;
    /** 自定义判断组件树节点是否可展开（即是否要展示为拥有子节点的形态）的函数 */
    layerNodeIsExpandable?: IsExpandableFunction;
    /** 自定义判断当前正在拖动的源是否可以拖入目标节点内部，详见 EditorProps.canDropIn */
    canDropIn?: CanDropInFunction;
    /** 组件树节点双击前的钩子函数，返回 false 则阻止默认的双击行为 */
    beforeLayerNodeDblclick?: (_event: MouseEvent, _data: TreeNodeData) => Promise<boolean | void> | boolean | void;
  }>(),
  {
    data: () => ({
      type: 'tabs',
      status: '组件',
      items: [SideItemKey.COMPONENT_LIST, SideItemKey.LAYER, SideItemKey.CODE_BLOCK, SideItemKey.DATA_SOURCE],
    }),
  },
);

const { depService, uiService, propsService } = useServices();

const collecting = computed(() => depService.get('collecting'));
const taskLength = computed(() => depService.get('taskLength'));
const tipsBarVisible = ref(true);

const floatBoxWidth = computed(() => uiService.get('columnWidth')[ColumnLayout.LEFT]);
const frameworkWidth = computed(() => uiService.get('frameworkRect')?.width || 0);
const { height: editorContentHeight } = useEditorContentHeight();
const columnLeftHeight = ref(0);

const unWatchEditorContentHeight = watch(
  editorContentHeight,
  (height) => {
    if (height) {
      columnLeftHeight.value = height * 0.5;
      nextTick().then(() => {
        unWatchEditorContentHeight();
      });
    }
  },
  {
    immediate: true,
  },
);

uiService.set('sideBarActiveTabName', props.data?.status || '');

const getItemConfig = (data: SideItem): SideComponent => {
  const map: Record<string, SideComponent> = {
    [SideItemKey.COMPONENT_LIST]: {
      $key: SideItemKey.COMPONENT_LIST,
      type: 'component',
      icon: Box,
      text: '组件',
      component: ComponentListPanel,
      slots: {},
    },
    layer: {
      $key: SideItemKey.LAYER,
      type: 'component',
      icon: Finished,
      text: '已选组件',
      props: {
        layerContentMenu: props.layerContentMenu,
        customContentMenu: props.customContentMenu,
        indent: props.indent,
        nextLevelIndentIncrement: props.nextLevelIndentIncrement,
        isExpandable: props.layerNodeIsExpandable,
        canDropIn: props.canDropIn,
        beforeNodeDblclick: props.beforeLayerNodeDblclick,
      },
      listeners: {
        'node-dblclick': (event: MouseEvent, nodeData: TreeNodeData) => emit('layer-node-dblclick', event, nodeData),
      },
      component: LayerPanel,
      slots: {},
    },
    [SideItemKey.CODE_BLOCK]: {
      $key: SideItemKey.CODE_BLOCK,
      type: 'component',
      icon: EditPen,
      text: '代码编辑',
      component: CodeBlockListPanel,
      props: {
        indent: props.indent,
        nextLevelIndentIncrement: props.nextLevelIndentIncrement,
        customContentMenu: props.customContentMenu,
      },
      slots: {},
    },
    [SideItemKey.DATA_SOURCE]: {
      $key: SideItemKey.DATA_SOURCE,
      type: 'component',
      icon: Coin,
      text: '数据源',
      component: DataSourceListPanel,
      props: {
        indent: props.indent,
        nextLevelIndentIncrement: props.nextLevelIndentIncrement,
        customContentMenu: props.customContentMenu,
      },
      slots: {},
    },
  };

  return typeof data === 'string' ? map[data] : data;
};

const sideBarItems = computed(() =>
  props.data.items
    .map((item) => getItemConfig(item))
    .filter((item) => {
      if (item.$key === SideItemKey.DATA_SOURCE) {
        return !propsService.getDisabledDataSource();
      }
      if (item.$key === SideItemKey.CODE_BLOCK) {
        return !propsService.getDisabledCodeBlock();
      }
      return true;
    }),
);

watch(
  sideBarItems,
  (items) => {
    uiService.set('sideBarItems', items);
  },
  {
    immediate: true,
  },
);

const slideKeys = computed(() => sideBarItems.value.map((sideBarItem) => sideBarItem.$key));

const {
  dragstartHandler,
  dragendHandler,
  moveStartHandler,
  moveEndHandler,
  openFloatBox,
  floatBoxStates,
  showingBoxKeys,
} = useFloatBox(slideKeys, () => ({
  width: floatBoxWidth.value,
  height: columnLeftHeight.value,
}));

watch(
  showingBoxKeys,
  (keys) => {
    uiService.set('sideBarFloatBoxKeys', [...keys]);
  },
  { immediate: true },
);

// 拆分列容器由 Framework 渲染并 provide，Sidebar 单独使用时没有宿主，拆分能力自动关闭
const splitEls = inject<Record<string, HTMLElement> | null>('sideBarSplitEls', null);
const { columns: splitColumns, setColumns, split, close: closeSplit, canSplit } = useSideBarSplit();

// storage 恢复出来的列可能已不在当前侧栏面板中（如面板被禁用），剪掉避免渲染空列
watch(
  sideBarItems,
  (items) => {
    const keys = items.map((item) => item.$key);
    const next = splitColumns.value.filter((column) => keys.includes(column.key));
    if (next.length !== splitColumns.value.length) {
      setColumns(next);
    }
  },
  { immediate: true },
);

const { activeTabName, outKeys, isSplit, isSplitDisabled } = useSideBarActiveTab({
  sideBarItems,
  showingBoxKeys,
  splitColumns,
  canSplit,
  closeSplit,
});

watch(
  () => props.data.status,
  (status) => {
    activeTabName.value = status || '0';
  },
);

const headerItemClickHandler = async (config: SideComponent, index: number) => {
  if (typeof config.beforeClick === 'function') {
    if ((await config.beforeClick(config)) === false) {
      return;
    }
  }
  activeTabName.value = config.text || config.$key || `${index}`;
};

defineExpose({
  activeTabName,
});
</script>
