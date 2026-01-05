/**
 * 生成唯一ID的工具函数
 * 避免使用Date.now()导致的ID冲突
 */

let idCounter = 0;

/**
 * 生成基于时间戳和计数器的唯一ID
 * @returns 唯一标识符字符串
 */
export const generateUniqueId = (): string => {
  return `${Date.now()}-${idCounter++}-${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * 重置ID计数器（主要用于测试）
 */
export const resetIdCounter = (): void => {
  idCounter = 0;
};
