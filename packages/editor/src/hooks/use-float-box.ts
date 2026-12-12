import { computed, ComputedRef, onBeforeUnmount, ref, watch } from 'vue';

import { Protocol } from '@editor/services/sdk-instance';
import { SIDE_BAR_FLOAT_BOX_STORAGE_KEY } from '@editor/utils/const';
import { clampFloatBoxRect, type FloatBoxRect } from '@editor/utils/float-box';

import { useServices } from './use-services';
import { useWindowRect } from './use-window-rect';

interface State extends FloatBoxRect {
  status: boolean;
}

type FloatBoxStates = Record<string, State>;

export const useFloatBox = (
  slideKeys: ComputedRef<string[]>,
  getDefaultSize: () => { width: number; height: number } = () => ({ width: 0, height: 0 }),
) => {
  const { uiService, storageService } = useServices();

  const cachedStates = storageService.getItem(SIDE_BAR_FLOAT_BOX_STORAGE_KEY, {
    protocol: Protocol.JSON,
  }) as FloatBoxStates | null;

  const createState = (key: string): State => {
    const cached = cachedStates?.[key];
    const defaults = getDefaultSize();
    const state: State = {
      status: cached?.status === true,
      left: cached?.left || 0,
      top: cached?.top || 0,
      width: cached?.width || defaults.width,
      height: cached?.height || defaults.height,
    };
    return state.status ? { ...state, ...clampFloatBoxRect(state) } : state;
  };

  const floatBoxStates = ref<FloatBoxStates>(
    slideKeys.value.reduce((total, cur) => ({ ...total, [cur]: createState(cur) }), {}),
  );

  const showingBoxKeys = computed(() =>
    Object.keys(floatBoxStates.value).filter((key) => floatBoxStates.value[key].status),
  );

  watch(
    floatBoxStates,
    (states) => {
      storageService.setItem(SIDE_BAR_FLOAT_BOX_STORAGE_KEY, states, { protocol: Protocol.JSON });
    },
    { deep: true },
  );

  // 浏览器尺寸变化后，把已打开的浮窗收敛回可视区域
  const { rect: windowRect } = useWindowRect();
  watch(windowRect, () => {
    Object.values(floatBoxStates.value).forEach((state) => {
      if (!state.status) return;
      Object.assign(state, clampFloatBoxRect(state));
    });
  });

  const dragState = {
    startOffset: {
      x: 0,
      y: 0,
    },
    isDragging: false,
  };

  const dragstartHandler = (e: DragEvent) => {
    dragState.isDragging = true;

    dragState.startOffset.x = e.clientX;
    dragState.startOffset.y = e.clientY;
  };

  const effectiveDistance = 20;

  const dragendHandler = (key: string, e: DragEvent) => {
    if (!dragState.isDragging) return;

    const { startOffset } = dragState;

    if (
      Math.abs(startOffset.x - e.clientX) > effectiveDistance ||
      Math.abs(startOffset.y - e.clientY) > effectiveDistance
    ) {
      const navMenuRect = uiService.get('navMenuRect');
      floatBoxStates.value[key] = {
        status: true,
        ...clampFloatBoxRect({
          left: e.clientX,
          top: navMenuRect.top + navMenuRect.height,
          ...getDefaultSize(),
        }),
      };
    }

    dragState.isDragging = false;
  };

  const dragoverHandler = (e: DragEvent) => {
    if (!dragState.isDragging) return;
    e.preventDefault();
  };

  const blurHandler = () => {
    dragState.startOffset.x = 0;
    dragState.startOffset.y = 0;

    dragState.isDragging = false;
  };

  globalThis.document.body.addEventListener('dragover', dragoverHandler);
  globalThis.addEventListener('blur', blurHandler);

  onBeforeUnmount(() => {
    globalThis.document.body.removeEventListener('dragover', dragoverHandler);
    globalThis.removeEventListener('blur', blurHandler);
  });

  watch(
    () => slideKeys.value,
    (slideKeys) => {
      slideKeys.forEach((key) => {
        if (!floatBoxStates.value[key]) {
          floatBoxStates.value[key] = createState(key);
        }
      });
    },
    {
      deep: true,
      immediate: true,
    },
  );

  return {
    dragstartHandler,
    dragendHandler,
    floatBoxStates,
    showingBoxKeys,
  };
};
