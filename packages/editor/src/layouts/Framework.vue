<template>
  <div
    ref="content"
    :class="['m-editor', theme ? `m-editor--${theme}` : '', theme ? `m-theme--${theme}` : '']"
    :style="rootStyle"
  >
    <slot name="header"></slot>

    <slot name="nav"></slot>

    <slot name="content-before"></slot>

    <slot name="src-code" v-if="showSrc">
      <CodeEditor
        class="m-editor-content"
        editor-custom-type="m-editor-content"
        :init-values="root"
        :options="codeOptions"
        @save="saveCode"
      ></CodeEditor>
    </slot>

    <SplitView
      v-show="!showSrc"
      ref="splitView"
      class="m-editor-content"
      left-class="m-editor-framework-left"
      center-class="m-editor-framework-center"
      right-class="m-editor-framework-right"
      :left="hideLeftColumn ? 0 : columnWidth.left"
      :right="hideRightColumn ? 0 : columnWidth.right"
      :min-left="hideLeftColumn ? 0 : minLeftColumnWidth"
      :min-right="hideRightColumn ? 0 : minRightColumnWidth"
      :min-center="minCenterColumnWidth"
      :splits="splits"
      :min-split="MIN_SPLIT_COLUMN_WIDTH"
      :width="frameworkRect.width"
      @change="columnWidthChange"
      @update:splits="setColumns"
      @reset="resetColumn"
    >
      <template v-if="!hideSidebar" #left>
        <slot name="sidebar"></slot>
      </template>

      <template #split="{ columnKey }">
        <div class="m-editor-framework-split" :ref="(el) => setSplitEl(columnKey, el)"></div>
      </template>

      <template #center>
        <slot v-if="page" name="workspace"></slot>
        <slot v-else name="empty">
          <AddPageBox :disabled-page-fragment="disabledPageFragment"></AddPageBox>
        </slot>

        <slot name="page-bar">
          <PageBar
            :disabled-page-fragment="disabledPageFragment"
            :page-bar-sort-options="pageBarSortOptions"
            :filter-function="pageFilterFunction"
          >
            <template #page-bar-add-button><slot name="page-bar-add-button"></slot></template>
            <template #page-bar-title="{ page }"><slot name="page-bar-title" :page="page"></slot></template>
            <template #page-bar-popover="{ page }"><slot name="page-bar-popover" :page="page"></slot></template>
            <template #page-list-popover="{ list }"><slot name="page-list-popover" :list="list"></slot></template>
          </PageBar>
        </slot>
      </template>

      <template v-if="page" #right>
        <slot name="props-panel"></slot>
      </template>
    </SplitView>

    <slot name="content-after"></slot>
    <slot name="footer"></slot>
  </div>
</template>

<script lang="ts" setup>
import { computed, inject, nextTick, provide, shallowReactive, useTemplateRef, watch } from 'vue';

import type { MPage, MPageFragment } from '@tmagic/core';

import SplitView from '@editor/components/SplitView.vue';
import { useElementRect } from '@editor/hooks/use-element-rect';
import { useLayoutColumns } from '@editor/hooks/use-layout-columns';
import { useServices } from '@editor/hooks/use-services';
import type { FrameworkSlots, PageBarSortOptions } from '@editor/type';
import { getEditorConfig } from '@editor/utils/config';
import { MIN_EDITOR_HEIGHT, MIN_SPLIT_COLUMN_WIDTH } from '@editor/utils/const';

import PageBar from './page-bar/PageBar.vue';
import AddPageBox from './AddPageBox.vue';
import CodeEditor from './CodeEditor.vue';

defineSlots<FrameworkSlots>();

defineOptions({
  name: 'MEditorFramework',
});

const props = defineProps<{
  disabledPageFragment: boolean;
  pageBarSortOptions?: PageBarSortOptions;
  pageFilterFunction?: (_page: MPage | MPageFragment, _keyword: string) => boolean;
  /** 是否隐藏左侧面板 */
  hideSidebar?: boolean;
  /** 主题名称，会在根节点追加 `m-editor--<theme>` 修饰类 */
  theme?: string;
}>();

const codeOptions = inject('codeOptions', {});
const { editorService, uiService } = useServices();

const contentEl = useTemplateRef<HTMLDivElement>('content');
const splitViewRef = useTemplateRef<InstanceType<typeof SplitView>>('splitView');

const root = computed(() => editorService.get('root'));
const page = computed(() => editorService.get('page'));

const pageLength = computed(() => editorService.get('pageLength') || 0);
const showSrc = computed(() => uiService.get('showSrc'));

const {
  columnWidth,
  minLeftColumnWidth,
  minCenterColumnWidth,
  minRightColumnWidth,
  hideLeftColumn,
  hideRightColumn,
  splits,
  setColumns,
  columnWidthChange,
  resetColumn,
} = useLayoutColumns({ hideSidebar: () => props.hideSidebar });

const frameworkRect = computed(() => uiService.get('frameworkRect'));

// 最小宽度取可见列最小宽度之和，拆分列由 SplitView 自身的 min-width 撑开；
// 浏览器窗口更小时出滚动条，而不是把各列和浮窗压扁。
// CSS 变量供停靠态浮窗取上限：它的父容器是收起态的列容器（宽度 0），按视口算会在窗口很小时把浮窗压扁。
const rootStyle = computed(() => {
  const minWidth =
    (hideLeftColumn.value ? 0 : minLeftColumnWidth.value) +
    minCenterColumnWidth.value +
    (hideRightColumn.value ? 0 : minRightColumnWidth.value);

  return (
    `min-width: ${minWidth}px;` +
    `min-height: ${MIN_EDITOR_HEIGHT}px;` +
    `--editor-framework-width: ${frameworkRect.value.width}px;` +
    `--editor-framework-height: ${frameworkRect.value.height}px;`
  );
});

// 拆分列容器由 Framework 渲染、Sidebar 消费（Teleport 目标），
// 用函数 ref 把元素登记进响应式表，Sidebar 侧才能在容器出现后拿到 target
const splitEls = shallowReactive<Record<string, HTMLElement>>({});
provide('sideBarSplitEls', splitEls);

const setSplitEl = (key: string, el: unknown) => {
  if (el instanceof HTMLElement) {
    splitEls[key] = el;
  } else {
    delete splitEls[key];
  }
};

watch(pageLength, () => {
  splitViewRef.value?.updateWidth();
});

useElementRect(
  () => contentEl.value,
  (rect) => {
    uiService.set('frameworkRect', {
      width: rect.width,
      height: rect.height,
      left: rect.left,
      top: rect.top,
    });
  },
);

// 画布列位置由 DOM 实测写入，NavMenu 据此对齐菜单中间列，不必再从 columnWidth 推导
const { measure: measureCenterColumn } = useElementRect(
  () => splitViewRef.value?.centerEl,
  (rect) => {
    uiService.set('centerColumnRect', { left: rect.left, width: rect.width });
  },
);

// 中心列被夹在最小宽度时左右列此消彼长：宽度不变但位置变了，ResizeObserver 不会触发
watch([columnWidth, splits, hideLeftColumn, hideRightColumn], () => nextTick(measureCenterColumn));

const saveCode = (value: string) => {
  try {
    const parseDSL = getEditorConfig('parseDSL');
    editorService.set('root', parseDSL(value), { historySource: 'root-code' });
  } catch (e: any) {
    console.error(e);
  }
};
</script>
