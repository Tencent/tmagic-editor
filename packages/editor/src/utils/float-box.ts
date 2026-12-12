export interface FloatBoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 浮窗挂在 body 上，left/top 即视口坐标；收敛到整个浏览器可视区域。 */
export const clampFloatBoxRect = (rect: FloatBoxRect): FloatBoxRect => {
  const viewportWidth = globalThis.innerWidth || 0;
  const viewportHeight = globalThis.innerHeight || 0;
  const width = viewportWidth ? Math.min(rect.width, viewportWidth) : rect.width;
  const height = viewportHeight ? Math.min(rect.height, viewportHeight) : rect.height;

  return {
    left: Math.min(Math.max(rect.left, 0), Math.max(viewportWidth - width, 0)),
    top: Math.min(Math.max(rect.top, 0), Math.max(viewportHeight - height, 0)),
    width,
    height,
  };
};
