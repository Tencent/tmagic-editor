export interface FloatBoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 浮窗挂在 body 上，left/top 即视口坐标；只把左上角收敛回浏览器可视区域。
 *
 * 尺寸不随视口压缩：编辑器有最小宽高，窗口更小时出滚动条。若这里按视口收缩宽高，
 * 窗口一小浮窗就被压成竖排标题并写回缓存，窗口恢复后也回不去。
 */
export const clampFloatBoxRect = (rect: FloatBoxRect): FloatBoxRect => {
  const viewportWidth = globalThis.innerWidth || 0;
  const viewportHeight = globalThis.innerHeight || 0;

  return {
    left: Math.min(Math.max(rect.left, 0), Math.max(viewportWidth - rect.width, 0)),
    top: Math.min(Math.max(rect.top, 0), Math.max(viewportHeight - rect.height, 0)),
    width: rect.width,
    height: rect.height,
  };
};
