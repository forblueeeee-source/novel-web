/**
 * 类型守卫工具
 * 用于验证后端API返回的数据类型
 */
import type { TaskProgress } from '../types';

/**
 * 有效的任务状态列表
 */
export const VALID_STATUSES = [
  'pending',
  'running',
  'completed',
  'failed',
  'cancelled',
] as const;

/**
 * 检查字符串是否为有效的任务状态
 */
export function isValidStatus(status: unknown): status is TaskProgress['status'] {
  return typeof status === 'string' && VALID_STATUSES.includes(status as any);
}

/**
 * 验证并返回有效的任务状态，无效时返回fallback
 * @param status - 待验证的状态
 * @param fallback - 无效时返回的默认值
 */
export function validateBackendStatus(
  status: unknown,
  fallback: TaskProgress['status'] = 'pending'
): TaskProgress['status'] {
  if (isValidStatus(status)) {
    return status;
  }
  
  console.warn(
    `[TypeGuard] Invalid status from backend: ${JSON.stringify(status)}, using fallback '${fallback}'`
  );
  return fallback;
}

/**
 * 验证数字是否在有效范围内
 */
export function isValidProgress(progress: unknown): progress is number {
  return typeof progress === 'number' && progress >= 0 && progress <= 100;
}

/**
 * 验证并返回有效的进度值
 */
export function validateProgress(progress: unknown): number {
  if (isValidProgress(progress)) {
    return progress;
  }
  
  const numProgress = Number(progress);
  if (!isNaN(numProgress)) {
    return Math.max(0, Math.min(100, numProgress));
  }
  
  console.warn(`[TypeGuard] Invalid progress: ${progress}, using 0`);
  return 0;
}
