<template>
  <FloatingBox
    docked
    v-model:visible="floatVisible"
    v-model:height="floatBoxRect.height"
    v-model:width="floatBoxRect.width"
    :position="floatBoxRect"
    @update:position="Object.assign(floatBoxRect, $event)"
    title="属性配置"
    :framework-width="frameworkWidth"
  >
    <template #body>
      <div ref="propsPanel" class="m-editor-props-panel" v-show="nodes.length === 1">
        <TMagicButton
          v-if="!floatVisible"
          class="m-editor-props-panel-float-icon"
          link
          size="small"
          title="浮动"
          :class="{ 'with-style-panel': showStylePanel }"
          @click="openFloat"
        >
          <MIcon :icon="TopRight"></MIcon>
        </TMagicButton>

        <slot name="props-panel-header"></slot>
        <FormPanel
          ref="propertyFormPanel"
          class="m-editor-props-property-panel"
          :class="{ 'show-style-panel': showStylePanel }"
          :config="curFormConfig"
          :values="values"
          :form-key="formKey"
          :disabledShowSrc="disabledShowSrc"
          @submit="(v, eventData, error) => submit(v, eventData, error, 'props')"
          @submit-error="errorHandler"
          @form-error="errorHandler"
          @mounted="mountedHandler"
          @unmounted="unmountedHandler"
        ></FormPanel>

        <Resizer v-if="showStylePanel" @change="widthChange"></Resizer>

        <FormPanel
          v-if="showStylePanel"
          class="m-editor-props-style-panel"
          label-position="top"
          code-value-key="style"
          :config="styleFormConfig"
          :values="values"
          :form-key="formKey"
          :disabledShowSrc="disabledShowSrc"
          @submit="(v, eventData, error) => submit(v, eventData, error, 'style')"
          @submit-error="errorHandler"
          @form-error="errorHandler"
        >
          <template #props-form-panel-header>
            <div class="m-editor-props-style-panel-title">
              <span>样式</span>
              <div>
                <TMagicButton link size="small" @click="toggleStylePanel(false)"
                  ><MIcon :icon="Close"></MIcon
                ></TMagicButton>
              </div>
            </div>
          </template>
        </FormPanel>

        <TMagicButton
          v-if="showStylePanelToggleButton && !showStylePanel"
          class="m-editor-props-panel-style-icon"
          circle
          @click="toggleStylePanel(true)"
        >
          <MIcon :icon="Sugar"></MIcon>
        </TMagicButton>
      </div>
    </template>
  </FloatingBox>
</template>

<script lang="ts" setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, watchEffect } from 'vue';
import { Close, Sugar, TopRight } from '@element-plus/icons-vue';
import type { OnDrag } from 'gesto';

import { type MNode } from '@tmagic/core';
import { TMagicButton } from '@tmagic/design';
import type { ContainerChangeEventData, FormValue } from '@tmagic/form';
import { setValueByKeyPath } from '@tmagic/utils';

import FloatingBox from '@editor/components/FloatingBox.vue';
import MIcon from '@editor/components/Icon.vue';
import Resizer from '@editor/components/Resizer.vue';
import { ENABLE_PROPS_FORM_VALIDATE } from '@editor/editorProps';
import { useEditorContentHeight } from '@editor/hooks/use-editor-content-height';
import { useServices } from '@editor/hooks/use-services';
import { useWindowRect } from '@editor/hooks/use-window-rect';
import { Protocol } from '@editor/services/sdk-instance';
import type { NodeInvalidSource, PropsPanelSlots } from '@editor/type';
import { styleTabConfig } from '@editor/utils';
import {
  DEFAULT_RIGHT_COLUMN_WIDTH,
  PROPS_PANEL_FLOAT_BOX_STORAGE_KEY,
  PROPS_PANEL_FLOAT_STORAGE_KEY,
  PROPS_PANEL_WIDTH_STORAGE_KEY,
  RIGHT_COLUMN_WIDTH_STORAGE_KEY,
} from '@editor/utils/const';
import { clampFloatBoxRect, type FloatBoxRect } from '@editor/utils/float-box';

import FormPanel from './FormPanel.vue';
import { useStylePanel } from './use-style-panel';

defineSlots<PropsPanelSlots>();

defineOptions({
  name: 'MEditorPropsPanel',
});

defineProps<{
  disabledShowSrc?: boolean;
}>();

const emit = defineEmits<{
  'submit-error': [e: any];
  'form-error': [e: any];
  mounted: [internalInstance: InstanceType<typeof FormPanel>];
  unmounted: [];
}>();

const { editorService, uiService, propsService, storageService } = useServices();

const enablePropsFormValidate = inject(
  ENABLE_PROPS_FORM_VALIDATE,
  computed(() => false),
);

const values = ref<FormValue>({});
// ts类型应该是FormConfig， 但是打包时会出错，所以暂时用any
const curFormConfig = ref<any>([]);
const node = computed(() => editorService.get('node'));
const nodes = computed(() => editorService.get('nodes'));
// 同类型组件的配置结构完全一致，MForm 不会重建整棵表单树；用节点 id 标识数据实体，
// 让叶子字段在切换选中时重挂，避免上一个节点的字段本地状态（如事件动作参数）串到新节点。
// 必须跟随 values 而不是 node：values 在 getPropsConfig 异步返回后才更新，
// 若 key 先于 values 变化，叶子字段会以旧节点的值重挂，新值到达后不再重挂。
const formKey = computed(() => values.value.id ?? '');

const styleFormConfig = [
  {
    tabPosition: 'right',
    items: styleTabConfig.items,
  },
];

// 用单调递增序号标记每次 init 调用，只让"最新一次"的 await 结果落到 ref 上。
// 避免节点快速切换时多个 init 并发 + 解析顺序错乱导致 stale config 覆盖最新选中节点，
// 以及组件已卸载 / FormPanel 正在 remount 的中间态下写 ref 触发 Vue setRef 把 __vnode
// 设到 null 上的报错（TypeError: Cannot set properties of null (setting '__vnode')）。
let initSeq = 0;
let mounted = true;

const init = async () => {
  initSeq += 1;
  const seq = initSeq;

  if (!node.value) {
    if (seq !== initSeq || !mounted) return;
    curFormConfig.value = [];
    return;
  }

  const type = node.value.type || (node.value.items ? 'container' : 'text');
  const config = await propsService.getPropsConfig(type, { node: node.value });

  // 期间被新一次 init 取代 / 组件已卸载，丢弃本次结果
  if (seq !== initSeq || !mounted) return;
  if (!node.value) return;

  curFormConfig.value = config;
  values.value = node.value;
};

watchEffect(init);
propsService.on('props-configs-change', init);

onBeforeUnmount(() => {
  mounted = false;
  propsService.off('props-configs-change', init);
});

const submit = async (
  v: MNode,
  eventData?: ContainerChangeEventData,
  error?: any,
  source: NodeInvalidSource = 'props',
) => {
  try {
    if (!v.id) {
      v.id = values.value.id;
    }

    // 区分操作途径：表单字段编辑（MForm @change）会带上 eventData（含 changeRecords）；
    // 源码编辑器（CodeEditor @save → saveCode）保存时不带 eventData，据此标记为「源码编辑器」。
    const historySource = eventData ? 'props' : 'code';
    // 源码编辑统一走整节点 replace，避免 merge 保留已删除字段。
    const replace = historySource === 'code';

    let newValue: MNode;

    if (replace) {
      if (source === 'style') {
        // 样式面板源码仅提交 { style }：先把新 style 替换到原节点上，再整节点覆盖。
        newValue = {
          ...values.value,
          id: v.id || values.value.id,
          style: { ...(v.style || {}) },
        };
      } else {
        // 属性面板源码提交完整节点 DSL
        newValue = { ...v };
      }
    } else {
      newValue = {
        ...v,
        style: {},
      };

      if (v.style) {
        // 空字符串样式值表示「清除该样式」，需保留才能在 doUpdate 的 mergeWith 中覆盖旧值。
        // 表单编辑：先过滤掉空字符串（避免表单默认空值污染 DSL），
        // 再按 changeRecords 恢复被主动清空的字段。
        Object.entries(v.style).forEach(([key, value]) => {
          if (value !== '' && newValue.style) {
            newValue.style[key] = value;
          }
        });

        eventData?.changeRecords?.forEach((record) => {
          if (record.propPath?.startsWith('style') && record.value === '') {
            setValueByKeyPath(record.propPath, record.value, newValue);
          }
        });
      }
    }

    editorService.update(newValue, {
      changeRecords: eventData?.changeRecords,
      historySource,
      replace,
      // 启用校验联动时，仅校验失败（error 存在）才把错误信息随更新传入 editorService 记录；
      // 其余情况（含表单校验成功、CodeEditor 源码保存）不携带 invalidInfo，由 editorService 在执行 update 时统一清除该节点错误。
      ...(enablePropsFormValidate.value && error
        ? { invalidInfo: { id: newValue.id, source, error: error?.message } }
        : {}),
    });
  } catch (e: any) {
    emit('submit-error', e);
  }
};

const errorHandler = (e: any) => {
  emit('form-error', e);
};

const mountedHandler = () => {
  if (propertyFormPanelRef.value) {
    emit('mounted', propertyFormPanelRef.value);
  }
};

const unmountedHandler = () => {
  emit('unmounted');
};

const propsPanelEl = useTemplateRef('propsPanel');
const propsPanelWidth = ref(
  storageService.getItem(PROPS_PANEL_WIDTH_STORAGE_KEY, { protocol: Protocol.NUMBER }) || 300,
);

onMounted(() => {
  propsPanelEl.value?.style.setProperty('--props-style-panel-width', `${Math.max(propsPanelWidth.value, 0)}px`);
});

const widthChange = ({ deltaX }: OnDrag) => {
  if (!propsPanelEl.value) {
    return;
  }

  const width = globalThis.parseFloat(
    getComputedStyle(propsPanelEl.value).getPropertyValue('--props-style-panel-width'),
  );

  const { right } = uiService.get('columnWidth');
  // 右栏收起后不应再调整样式面板宽度，否则会得到负宽度
  if (right <= 0) return;

  let value = width - deltaX;
  if (value > right) {
    value = right - 40;
  }
  propsPanelWidth.value = Math.max(value, 0);
};

watch(propsPanelWidth, (value) => {
  propsPanelEl.value?.style.setProperty('--props-style-panel-width', `${value}px`);
  storageService.setItem(PROPS_PANEL_WIDTH_STORAGE_KEY, value, { protocol: Protocol.NUMBER });
});

const { showStylePanel, showStylePanelToggleButton, toggleStylePanel } = useStylePanel(
  {
    storageService,
    uiService,
  },
  propsPanelWidth,
);

// 浮动面板复用当前属性面板的同一个组件实例，只通过 Teleport 移动 DOM，避免重新渲染导致表单状态丢失。
// 是否浮动写入缓存，浏览器刷新后按上次状态恢复。
const floatVisible = ref(
  storageService.getItem(PROPS_PANEL_FLOAT_STORAGE_KEY, { protocol: Protocol.BOOLEAN }) === true,
);
// width 为 0 表示尚未初始化
const floatBoxRect = ref<FloatBoxRect>({ left: 0, top: 0, width: 0, height: 0 });
const { height: editorContentHeight } = useEditorContentHeight();
const frameworkWidth = computed(() => uiService.get('frameworkRect')?.width || 0);

const getRestoredRightColumnWidth = () => {
  const cached = storageService.getItem(RIGHT_COLUMN_WIDTH_STORAGE_KEY, {
    protocol: Protocol.NUMBER,
  });
  return cached > 0 ? cached : DEFAULT_RIGHT_COLUMN_WIDTH;
};

const setRightColumnWidth = (right: number) => {
  uiService.set('columnWidth', { ...uiService.get('columnWidth'), right });
};

const setFloatBoxLayout = () => {
  const cache = storageService.getItem(PROPS_PANEL_FLOAT_BOX_STORAGE_KEY, {
    protocol: Protocol.JSON,
  });

  if (typeof cache?.width === 'number' && typeof cache?.height === 'number') {
    floatBoxRect.value = clampFloatBoxRect(cache);
    return;
  }

  // 收起右栏前先缓存宽度；刷新恢复时 columnWidth.right 已为 0，从缓存读取
  const width = uiService.get('columnWidth')?.right || getRestoredRightColumnWidth();
  storageService.setItem(RIGHT_COLUMN_WIDTH_STORAGE_KEY, width, { protocol: Protocol.NUMBER });
  // 默认贴可视区域右边缘、导航栏下方，left/top 交给 clamp 收敛
  const navMenuRect = uiService.get('navMenuRect');
  floatBoxRect.value = clampFloatBoxRect({
    left: Infinity,
    top: navMenuRect.top + navMenuRect.height,
    width,
    height: editorContentHeight.value,
  });
};

if (floatVisible.value) {
  setRightColumnWidth(0);
  setFloatBoxLayout();
}

// 浏览器尺寸变化后把浮窗收敛回可视区域
const { rect: windowRect } = useWindowRect();
watch(windowRect, () => {
  if (floatVisible.value && floatBoxRect.value.width) {
    floatBoxRect.value = clampFloatBoxRect(floatBoxRect.value);
  }
});

// 几何只在浮窗显示期间变化，变化即写缓存
watch(
  floatBoxRect,
  (rect) => {
    storageService.setItem(PROPS_PANEL_FLOAT_BOX_STORAGE_KEY, { ...rect }, { protocol: Protocol.JSON });
  },
  { deep: true },
);

const openFloat = () => {
  setFloatBoxLayout();
  floatVisible.value = true;
  setRightColumnWidth(0);
};

watch(floatVisible, (visible) => {
  storageService.setItem(PROPS_PANEL_FLOAT_STORAGE_KEY, visible, { protocol: Protocol.BOOLEAN });
  if (!visible) {
    setRightColumnWidth(getRestoredRightColumnWidth());
  }
});

onBeforeUnmount(() => {
  if (floatVisible.value) {
    setRightColumnWidth(getRestoredRightColumnWidth());
  }
});

const propertyFormPanelRef = useTemplateRef<InstanceType<typeof FormPanel>>('propertyFormPanel');
defineExpose({
  getFormState() {
    return propertyFormPanelRef.value?.configForm?.formState;
  },
  submit,
});
</script>
