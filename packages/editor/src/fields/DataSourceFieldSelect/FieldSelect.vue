<template>
  <div class="m-editor-data-source-field-select">
    <template v-if="dataSourceId">
      <TMagicCascader
        :model-value="selectFieldsId"
        clearable
        filterable
        :size="size"
        :disabled="disabled"
        :options="fieldsOptions"
        :props="{
          checkStrictly,
        }"
        @change="fieldChangeHandler"
      ></TMagicCascader>
    </template>

    <template v-else-if="checkStrictly">
      <TMagicSelect
        :model-value="selectDataSourceId"
        clearable
        filterable
        :size="size"
        :disabled="disabled"
        @change="dsChangeHandler"
      >
        <component
          v-for="option in dataSourcesOptions"
          class="tmagic-design-option"
          :key="option.value"
          :is="optionComponent?.component || 'el-option'"
          v-bind="
            optionComponent?.props({
              label: option.text,
              value: option.value,
              disabled: option.disabled,
            }) || {
              label: option.text,
              value: option.value,
              disabled: option.disabled,
            }
          "
        >
        </component>
      </TMagicSelect>

      <TMagicCascader
        :model-value="selectFieldsId"
        clearable
        filterable
        :size="size"
        :disabled="disabled"
        :options="fieldsOptions"
        :props="{
          checkStrictly,
        }"
        @change="fieldChangeHandler"
      ></TMagicCascader>
    </template>

    <TMagicCascader
      v-else
      clearable
      filterable
      :model-value="modelValue"
      :disabled="disabled"
      :size="size"
      :options="cascaderOptions"
      :props="{
        checkStrictly,
      }"
      @change="onChangeHandler"
    ></TMagicCascader>

    <TMagicTooltip
      v-if="selectDataSourceId && hasDataSourceSidePanel && !isCompare"
      :content="notEditable ? '查看' : '编辑'"
    >
      <TMagicButton class="m-fields-select-action-button" :size="size" @click="editHandler(selectDataSourceId)"
        ><MIcon :icon="!notEditable ? Edit : View"></MIcon
      ></TMagicButton>
    </TMagicTooltip>
  </div>
</template>

<script lang="ts" setup>
import { computed, inject, ref, watch } from 'vue';
import { Edit, View } from '@element-plus/icons-vue';

import type { DataSourceFieldType, DataSourceSchema } from '@tmagic/core';
import { getDesignConfig, TMagicButton, TMagicCascader, TMagicSelect, TMagicTooltip } from '@tmagic/design';
import { type FilterFunction, filterFunction, type FormState, type SelectOption } from '@tmagic/form';
import { DATA_SOURCE_FIELDS_SELECT_VALUE_PREFIX, removeDataSourceFieldPrefix } from '@tmagic/utils';

import MIcon from '@editor/components/Icon.vue';
import { useServices } from '@editor/hooks/use-services';
import { type EventBus, SideItemKey } from '@editor/type';
import {
  ensureSelectedArrayIndices,
  getCascaderOptionsFromFields,
  getDataSourceEditorData,
  isSideBarPanelOut,
} from '@editor/utils';

const props = defineProps<{
  /**
   * 是否要编译成数据源的data。
   * key: 不编译，就是要数据源id和field name;
   * value: 要编译（数据源data[`${filed}`]）
   * */
  value?: 'key' | 'value';
  disabled?: boolean;
  checkStrictly?: boolean;
  size?: 'large' | 'default' | 'small';
  dataSourceFieldType?: DataSourceFieldType[];
  /** 是否可以编辑数据源，disable表示的是是否可以选择数据源 */
  notEditable?: boolean | FilterFunction;
  /** 指定数据源ID，限定只能选择该数据源的字段 */
  dataSourceId?: string;
}>();

const emit = defineEmits<{
  change: [v: string[]];
}>();

const modelValue = defineModel<string[] | any>('modelValue', { default: () => [] });

const optionComponent = getDesignConfig('components')?.option;

const { dataSourceService, uiService, editorService } = useServices();
const mForm = inject<FormState | undefined>('mForm');
const eventBus = inject<EventBus | null>('eventBus', null);

const allDataSources = computed(() => dataSourceService.get('dataSources') || []);

const dataSources = computed(() => {
  if (!props.dataSourceId) return allDataSources.value;
  return allDataSources.value.filter((ds) => ds.id === props.dataSourceId);
});

const valueIsKey = computed(() => props.value === 'key');
const notEditable = computed(() => filterFunction(mForm, props.notEditable, props));

/** 对比模式下隐藏查看/编辑操作按钮，仅保留只读展示。 */
const isCompare = computed(() => Boolean(mForm?.isCompare));

const dataSourcesOptions = computed<SelectOption[]>(() =>
  dataSources.value.map((ds) => ({
    text: ds.title || ds.id,
    value: valueIsKey.value ? ds.id : `${DATA_SOURCE_FIELDS_SELECT_VALUE_PREFIX}${ds.id}`,
  })),
);

const selectDataSourceId = ref('');

const selectFieldsId = ref<string[]>([]);

watch(
  modelValue,
  (value) => {
    if (props.dataSourceId) {
      const dsIdValue = valueIsKey.value
        ? props.dataSourceId
        : `${DATA_SOURCE_FIELDS_SELECT_VALUE_PREFIX}${props.dataSourceId}`;
      selectDataSourceId.value = dsIdValue;
      selectFieldsId.value = Array.isArray(value) ? value : [];
    } else if (Array.isArray(value) && value.length) {
      const [dsId, ...fields] = value;
      selectDataSourceId.value = dsId;
      selectFieldsId.value = fields;
    } else {
      selectDataSourceId.value = '';
      selectFieldsId.value = [];
    }
  },
  {
    immediate: true,
  },
);

/**
 * 与 core `App.iteratorContainerType` 一致：默认包含 `iterator-container`，并包含业务追加的自定义类型。
 * runtime 还没就绪时只能识别默认类型。stage 是 markRaw，runtime 晚到不会让 computed 重算，
 * 所以在 runtime-ready 时把类型集合写进 ref。
 */
const iteratorContainerTypes = ref<{ has(_type: string): boolean } | null>(null);

const syncIteratorContainerTypes = () => {
  const types = editorService?.get('stage')?.renderer?.runtime?.getApp?.()?.iteratorContainerType;
  // runtime 在 iframe 里创建 Set 时，instanceof 对不上当前窗口的 Set，只认 has。
  iteratorContainerTypes.value = typeof types?.has === 'function' ? types : null;
};

watch(
  () => editorService?.get('stage') ?? null,
  (stage, _, onCleanup) => {
    syncIteratorContainerTypes();
    if (!stage?.on) return;
    stage.on('runtime-ready', syncIteratorContainerTypes);
    onCleanup(() => {
      stage.off('runtime-ready', syncIteratorContainerTypes);
    });
  },
  { immediate: true },
);

const isIteratorContainer = (type?: string) => {
  if (!type) return false;
  const types = iteratorContainerTypes.value;
  return types ? types.has(type) : type === 'iterator-container';
};

/** 迭代器容器自身不算子组件，只有放进它里面的节点才同时支持 array.xxx 和下标 */
const inIteratorChild = computed(() => {
  const nodeId = mForm?.initValues?.id;
  if (!editorService?.getNodeInfo || nodeId === undefined || nodeId === null || nodeId === '') return false;

  // getNodeInfo 内部只调用一次 getNodePath。path 最后一项是节点自身。
  const { path } = editorService.getNodeInfo(nodeId);
  return path.slice(0, -1).some((node) => isIteratorContainer(node.type));
});

const fieldOptions = (ds: DataSourceSchema) =>
  getCascaderOptionsFromFields(ds.fields, props.dataSourceFieldType, getDataSourceEditorData(ds), {
    directArrayElements: inIteratorChild.value,
  });

const fieldsOptions = computed(() => {
  const ds = allDataSources.value.find((ds) => ds.id === removeDataSourceFieldPrefix(selectDataSourceId.value));

  if (!ds) return [];

  const options = fieldOptions(ds);
  ensureSelectedArrayIndices(options, selectFieldsId.value);
  return options;
});

const cascaderOptions = computed(() => {
  const selected = Array.isArray(modelValue.value) ? modelValue.value : [];
  const selectedDsId = `${selected[0] ?? ''}`;
  const selectedFields = selected.slice(1);
  const options =
    dataSources.value?.map((ds) => {
      const value = valueIsKey.value ? ds.id : `${DATA_SOURCE_FIELDS_SELECT_VALUE_PREFIX}${ds.id}`;
      const children = fieldOptions(ds);
      if (value === selectedDsId) {
        ensureSelectedArrayIndices(children, selectedFields);
      }
      return {
        label: ds.title || ds.id,
        value,
        children,
      };
    }) || [];
  return options.filter((option) => option.children.length);
});

const dsChangeHandler = (v: string) => {
  modelValue.value = [v];
  emit('change', modelValue.value);
};

const fieldChangeHandler = (v: string[] = []) => {
  if (props.dataSourceId) {
    modelValue.value = v;
    emit('change', v);
  } else {
    modelValue.value = [selectDataSourceId.value, ...v];
    emit('change', modelValue.value);
  }
};

const onChangeHandler = (v: string[] = []) => {
  modelValue.value = v;
  emit('change', v);
};

const dataSourceSidePanel = computed(() =>
  uiService.get('sideBarItems').find((item) => item.$key === SideItemKey.DATA_SOURCE),
);

const hasDataSourceSidePanel = computed(() => dataSourceSidePanel.value);

const editHandler = (id: string) => {
  const sideBarItem = dataSourceSidePanel.value;
  if (sideBarItem && !isSideBarPanelOut(uiService, sideBarItem.$key)) {
    uiService.set('sideBarActiveTabName', sideBarItem.text || sideBarItem.$key || SideItemKey.DATA_SOURCE);
  }

  const dataSourceId = removeDataSourceFieldPrefix(id);
  const fieldPath = selectFieldsId.value;

  if (fieldPath.length) {
    eventBus?.emit('edit-data-source-field', dataSourceId, [...fieldPath]);
  } else {
    eventBus?.emit('edit-data-source', dataSourceId);
  }
};
</script>
