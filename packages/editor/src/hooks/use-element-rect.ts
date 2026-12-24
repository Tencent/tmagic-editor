import { onBeforeUnmount, watch } from 'vue';

/**
 * 监听元素尺寸变化并在元素出现时首测一次，回调统一给视口坐标（getBoundingClientRect）。
 * framework / navMenu / 画布列三处测量共用，避免各写一份 ResizeObserver。
 *
 * 用 getter 而不是 ref：元素可能晚于 setup 出现（模板 ref、子组件 expose 的元素），
 * watch 能同时覆盖「首次出现」和「被替换」两种情况。
 */
export const useElementRect = (getEl: () => HTMLElement | null | undefined, onRect: (rect: DOMRect) => void) => {
  const measure = () => {
    const el = getEl();
    if (el) {
      onRect(el.getBoundingClientRect());
    }
  };

  const observer = new ResizeObserver(() => measure());

  watch(
    getEl,
    (el, prevEl) => {
      if (prevEl) {
        observer.unobserve(prevEl);
      }

      if (!el) return;

      observer.observe(el);
      measure();
    },
    // 元素在渲染阶段才挂上，post 才能保证回调里拿到的是最新 DOM
    { immediate: true, flush: 'post' },
  );

  onBeforeUnmount(() => {
    observer.disconnect();
  });

  return {
    /** 位置变了但尺寸没变时 ResizeObserver 不会触发，需要手动重测 */
    measure,
  };
};
