/**
 * Tailwind CSS 类名合并工具
 * 结合 clsx 和 tailwind-merge 实现智能类名合并
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * 合并多个类名，自动处理冲突的 Tailwind 类
 * @example
 * cn('px-2 py-1', 'px-4') // => 'py-1 px-4'
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
