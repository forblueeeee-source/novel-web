/**
 * 位置计算工具函数
 */

/**
 * 生成随机书签位置（避开中间打字机区域）
 * - 左侧: 2% ~ 22%
 * - 右侧: 75% ~ 95%
 * - 高度: 5% ~ 55%
 * - 旋转: -5° ~ +5°
 */
export const getRandomPosition = (): { x: number; y: number; r: number } => {
  const side = Math.random() > 0.5 ? 'left' : 'right';
  const x = side === 'left' ? Math.random() * 20 + 2 : Math.random() * 20 + 75;
  const y = Math.random() * 50 + 5;
  const r = Math.random() * 10 - 5;
  return { x, y, r };
};
