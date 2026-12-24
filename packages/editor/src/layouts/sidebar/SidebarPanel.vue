<template>
  <Teleport :to="splitEl" :disabled="!split || !splitEl">
    <div
      :class="[
        state.status
          ? 'm-editor-sidebar-content-floating'
          : split
            ? 'm-editor-sidebar-content-split'
            : 'm-editor-sidebar-content',
        { 'm-editor-dep-collecting': collecting && !state.status },
      ]"
      v-show="[config.text, config.$key, `${index}`].includes(activeTabName) || state.status || split"
    >
      <div v-if="split" class="m-editor-sidebar-split-title">
        <span>{{ config.text }}</span>
        <MIcon :icon="Close" class="close-icon" @click="emit('close-split', config.$key)"></MIcon>
      </div>
      <FloatingBox
        class="m-editor-sidebar-float-box"
        docked
        :visible="state.status"
        :height="state.height"
        :width="state.width || floatBoxWidth"
        :title="config.text"
        :framework-width="frameworkWidth"
        :position="state"
        @update:visible="emit('update:visible', $event)"
        @update:height="emit('update:height', $event)"
        @update:width="emit('update:width', $event)"
        @update:position="emit('update:position', $event)"
        @move-start="emit('move-start')"
        @move-end="emit('move-end')"
      >
        <template #body>
          <component
            v-if="config?.component"
            :is="config.component"
            v-bind="config.props || {}"
            v-on="config?.listeners || {}"
          >
            <template
              #component-list="{ componentGroupList }"
              v-if="config.$key === 'component-list' || config.slots?.componentList"
            >
              <slot
                v-if="config.$key === 'component-list'"
                name="component-list"
                :component-group-list="componentGroupList"
              ></slot>
              <component v-else-if="config.slots?.componentList" :is="config.slots.componentList" />
            </template>

            <template
              #component-list-panel-header
              v-if="config.$key === 'component-list' || config.slots?.componentListPanelHeader"
            >
              <slot v-if="config.$key === 'component-list'" name="component-list-panel-header"></slot>
              <component
                v-else-if="config.slots?.componentListPanelHeader"
                :is="config.slots.componentListPanelHeader"
              />
            </template>

            <template
              #component-list-item="{ component }"
              v-if="config.$key === 'component-list' || config.slots?.componentListItem"
            >
              <slot v-if="config.$key === 'component-list'" name="component-list-item" :component="component"></slot>
              <component
                v-else-if="config.slots?.componentListItem"
                :is="config.slots.componentListItem"
                :component="component"
              />
            </template>

            <template #layer-panel-header v-if="config.$key === 'layer' || config.slots?.layerPanelHeader">
              <slot v-if="config.$key === 'layer'" name="layer-panel-header"></slot>
              <component v-else-if="config.slots?.layerPanelHeader" :is="config.slots.layerPanelHeader" />
            </template>

            <template
              #code-block-panel-header
              v-if="config.$key === 'code-block' || config.slots?.codeBlockPanelHeader"
            >
              <slot v-if="config.$key === 'code-block'" name="code-block-panel-header"></slot>
              <component v-else-if="config.slots?.codeBlockPanelHeader" :is="config.slots.codeBlockPanelHeader" />
            </template>

            <template
              #code-block-panel-tool="{ id, data }"
              v-if="config.$key === 'code-block' || config.slots?.codeBlockPanelTool"
            >
              <slot v-if="config.$key === 'code-block'" name="code-block-panel-tool" :id="id" :data="data"></slot>
              <component v-else-if="config.slots?.codeBlockPanelTool" :is="config.slots.codeBlockPanelTool" />
            </template>

            <template
              #code-block-panel-search
              v-if="config.$key === 'code-block' || config.slots?.codeBlockPanelSearch"
            >
              <slot v-if="config.$key === 'code-block'" name="code-block-panel-search"></slot>
              <component v-else-if="config.slots?.codeBlockPanelSearch" :is="config.slots.codeBlockPanelSearch" />
            </template>

            <template
              #layer-node-content="{ data: nodeData }"
              v-if="config.$key === 'layer' || config.slots?.layerNodeContent"
            >
              <slot v-if="config.$key === 'layer'" name="layer-node-content" :data="nodeData"></slot>
              <component
                v-else-if="config.slots?.layerNodeContent"
                :is="config.slots.layerNodeContent"
                :data="nodeData"
              />
            </template>

            <template
              #layer-node-label="{ data: nodeData }"
              v-if="config.$key === 'layer' || config.slots?.layerNodeLabel"
            >
              <slot v-if="config.$key === 'layer'" name="layer-node-label" :data="nodeData"></slot>
              <component v-else-if="config.slots?.layerNodeLabel" :is="config.slots.layerNodeLabel" :data="nodeData" />
            </template>

            <template
              #layer-node-tool="{ data: nodeData }"
              v-if="config.$key === 'layer' || config.slots?.layerNodeTool"
            >
              <slot v-if="config.$key === 'layer'" name="layer-node-tool" :data="nodeData"></slot>
              <component v-else-if="config.slots?.layerNodeTool" :is="config.slots.layerNodeTool" :data="nodeData" />
            </template>

            <template
              #data-source-panel-tool="{ data }"
              v-if="config.$key === 'data-source' || config.slots?.dataSourcePanelTool"
            >
              <slot v-if="config.$key === 'data-source'" name="data-source-panel-tool" :data="data"></slot>
              <component v-else-if="config.slots?.dataSourcePanelTool" :is="config.slots.dataSourcePanelTool" />
            </template>

            <template
              #data-source-panel-search
              v-if="config.$key === 'data-source' || config.slots?.dataSourcePanelSearch"
            >
              <slot v-if="config.$key === 'data-source'" name="data-source-panel-search"></slot>
              <component v-else-if="config.slots?.dataSourcePanelSearch" :is="config.slots.dataSourcePanelSearch" />
            </template>
          </component>
        </template>
      </FloatingBox>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { Close } from '@element-plus/icons-vue';

import FloatingBox from '@editor/components/FloatingBox.vue';
import MIcon from '@editor/components/Icon.vue';
import type { SidebarSlots, SideComponent } from '@editor/type';

defineSlots<SidebarSlots>();

defineOptions({
  name: 'MEditorSidebarPanel',
});

interface FloatBoxState {
  status: boolean;
  height: number;
  width: number;
  left: number;
  top: number;
}

defineProps<{
  config: SideComponent;
  index: number;
  activeTabName: string;
  state: FloatBoxState;
  splitEl?: HTMLElement | null;
  split: boolean;
  collecting: boolean;
  floatBoxWidth: number;
  frameworkWidth: number;
}>();

const emit = defineEmits<{
  'update:visible': [visible: boolean];
  'update:height': [height: number];
  'update:width': [width: number];
  'update:position': [position: { left: number; top: number }];
  'move-start': [];
  'move-end': [];
  'close-split': [key: string];
}>();
</script>
