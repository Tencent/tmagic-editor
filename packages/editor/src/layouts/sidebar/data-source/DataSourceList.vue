<template>
  <Tree
    ref="tree"
    tabindex="-1"
    :data="list"
    :node-status-map="nodeStatusMap"
    :indent="indent"
    :next-level-indent-increment="nextLevelIndentIncrement"
    @node-click="clickHandler"
    @node-contextmenu="nodeContentMenuHandler"
  >
    <template #tree-node-label="{ data }">
      <div
        :class="{
          ds: data.type === 'ds',
          hook: data.type === 'key',
          disabled: data.type === 'key' || data.type === 'ds',
        }"
      >
        {{ data.name }} {{ data.key ? `(${data.key})` : '' }}
      </div>
    </template>
    <template #tree-node-tool="{ data }">
      <TMagicTooltip v-if="data.type === 'ds'" effect="dark" :content="editable ? '编辑' : '查看'" placement="left">
        <TMagicButton
          link
          :icon="editable ? Edit : View"
          class="edit-icon"
          @click.stop="editHandler(`${data.key}`)"
        ></TMagicButton>
      </TMagicTooltip>
      <TMagicPopconfirm
        v-if="data.type === 'ds' && editable"
        title="确定删除?"
        placement="right"
        :teleported="true"
        @confirm="removeHandler(`${data.key}`)"
      >
        <template #reference>
          <span class="delete-icon-wrapper" @click.stop>
            <TMagicTooltip effect="dark" content="删除" placement="right">
              <TMagicButton link :icon="Close" class="edit-icon"></TMagicButton>
            </TMagicTooltip>
          </span>
        </template>
      </TMagicPopconfirm>
      <slot name="data-source-panel-tool" :data="data"></slot>
    </template>
  </Tree>
</template>

<script lang="ts" setup>
import { computed, useTemplateRef } from 'vue';
import { Close, Edit, View } from '@element-plus/icons-vue';

import { DepData, DepTargetType, Id, MNode } from '@tmagic/core';
import { TMagicButton, TMagicPopconfirm, TMagicTooltip } from '@tmagic/design';

import Tree from '@editor/components/Tree.vue';
import { useFilter } from '@editor/hooks/use-filter';
import { useNodeStatus } from '@editor/hooks/use-node-status';
import { useServices } from '@editor/hooks/use-services';
import { useTreeNavigation } from '@editor/hooks/use-tree-navigation';
import type { DataSourceListSlots, TreeNodeData } from '@editor/type';
import { KeyBindingContainerKey } from '@editor/utils/keybinding-config';

defineSlots<DataSourceListSlots>();

defineOptions({
  name: 'MEditorDataSourceList',
});

defineProps<{
  indent?: number;
  nextLevelIndentIncrement?: number;
}>();

const emit = defineEmits<{
  edit: [id: string];
  remove: [id: string];
  'node-contextmenu': [event: MouseEvent, data: TreeNodeData];
}>();

const services = useServices();
const { depService, editorService, dataSourceService } = services;

const editable = computed(() => dataSourceService.get('editable'));

const dataSources = computed(() => dataSourceService.get('dataSources'));

const dsDep = computed(() => depService.getTargets(DepTargetType.DATA_SOURCE));
const dsMethodDep = computed(() => depService.getTargets(DepTargetType.DATA_SOURCE_METHOD));
const dsCondDep = computed(() => depService.getTargets(DepTargetType.DATA_SOURCE_COND));

const getKeyTreeConfig = (dep: DepData[string], type?: string, parentKey?: Id) =>
  dep.keys.map((key) => ({
    name: key,
    id: `${parentKey}_${key}`,
    type: 'key',
    isMethod: type === 'method',
    isCond: type === 'cond',
  }));

const getNodeTreeConfig = (id: string, dep: DepData[string], type?: string, parentKey?: Id) => ({
  name: dep.name,
  type: 'node',
  id: `${parentKey}_${id}`,
  key: id,
  items: getKeyTreeConfig(dep, type, `${parentKey}_${id}`),
});

/**
 * 生成tree中依赖节点的数据
 * @param items 节点
 * @param deps 依赖
 * @param type 依赖类型
 */
const mergeChildren = (dsId: Id, pageItems: any[], deps: DepData, type?: string) => {
  Object.entries(deps).forEach(([id, dep]) => {
    // 按页面分类显示
    const page = pageItems.find((page) => page.key === dep.data?.pageId);

    // 已经生成过的节点
    const nodeItem = page?.items.find((item: any) => item.key === id);
    // 节点存在，则追加依赖的key
    if (nodeItem) {
      nodeItem.items = nodeItem.items.concat(getKeyTreeConfig(dep, type, nodeItem.key));
    } else {
      // 节点不存在，则生成
      page?.items.push(getNodeTreeConfig(id, dep, type, page.id));
    }
  });
};

const list = computed(() =>
  dataSources.value.map((ds) => {
    const dsDeps = dsDep.value[ds.id]?.deps || {};
    const dsMethodDeps = dsMethodDep.value[ds.id]?.deps || {};
    const dsCondDeps = dsCondDep.value[ds.id]?.deps || {};

    const items =
      editorService.get('root')?.items.map((page) => ({
        name: page.devconfig?.tabName || page.name,
        type: 'node',
        id: `${ds.id}_${page.id}`,
        key: page.id,
        items: [],
      })) || [];

    // 数据源依赖分为三种类型：key/node、method、cond，是分开存储，这里将其合并展示
    mergeChildren(ds.id, items, dsDeps);
    mergeChildren(ds.id, items, dsMethodDeps, 'method');
    mergeChildren(ds.id, items, dsCondDeps, 'cond');

    return {
      id: ds.id,
      key: ds.id,
      name: ds.title,
      type: 'ds',
      // 只有一个页面不显示页面分类
      items: items.length > 1 ? items.filter((page) => page.items.length) : items[0]?.items || [],
    };
  }),
);

const filterNode = (value: string, data: MNode): boolean => {
  if (!value) {
    return true;
  }
  return `${data.name}${data.id}`.toLocaleLowerCase().includes(value.toLocaleLowerCase());
};

const { nodeStatusMap } = useNodeStatus(list);
const { filterTextChangeHandler } = useFilter(list, nodeStatusMap, filterNode);

const editHandler = (id: string) => {
  emit('edit', id);
};

const removeHandler = (id: string) => {
  emit('remove', id);
};

// 选中组件
const selectComp = (compId: Id) => {
  const stage = editorService.get('stage');
  editorService.select(compId);
  stage?.select(compId);
};

/** 组件节点选中画布对应组件 */
const selectByNodeData = (data: TreeNodeData) => {
  if (data.type === 'node') {
    selectComp(data.key);
  }
};

const clickHandler = (event: MouseEvent, data: any) => {
  selectByNodeData(data);
};

const treeRef = useTemplateRef<InstanceType<typeof Tree>>('tree');

useTreeNavigation(services, {
  containerKey: KeyBindingContainerKey.DATA_SOURCE_PANEL,
  container: treeRef,
  nodeStatusMap,
  getRoots: () => list.value,
  // 聚焦行为与点击保持一致：组件节点同时选中画布组件
  onFocus: selectByNodeData,
  // 回车与点击编辑图标一致：数据源节点打开编辑 / 查看
  onEnter: (data) => {
    if (data.type === 'ds') editHandler(`${data.key}`);
  },
  // 点击节点不会留下选中态，失焦后把键盘导航的高亮复原
  onBlur: () => {
    for (const [, status] of nodeStatusMap.value.entries()) {
      status.selected = false;
    }
  },
});

const nodeContentMenuHandler = (event: MouseEvent, data: TreeNodeData) => {
  emit('node-contextmenu', event, data);
};

defineExpose({
  nodeStatusMap,
  filter: filterTextChangeHandler,
});
</script>
