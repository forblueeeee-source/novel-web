/**
 * 数据清洗和验证工具函数
 * 用于确保从 LocalStorage 读取的数据符合类型定义
 */
import type { BookmarkType, SavedSite } from '../types';
import { BOOKMARK_COLORS, DEFAULT_BOOKMARKS, DEFAULT_SAVED_SITES } from './constants';
import { normalizeHttpUrl, getDomain } from './urlNormalizer';

/**
 * 限制数值在指定范围内
 */
export const clampNumber = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/**
 * 获取下一个最大的 zIndex 值
 */
export const getNextZIndex = (items: BookmarkType[]): number =>
  items.reduce((max, note) => Math.max(max, note.zIndex || 0), 0) + 1;

/**
 * 清洗书签数据
 * - 验证必填字段
 * - 规范化 URL
 * - 确保数值范围合法
 * - 过滤掉无效数据
 */
export const sanitizeBookmarks = (value: unknown): BookmarkType[] => {
  if (!Array.isArray(value)) return DEFAULT_BOOKMARKS;

  return value.flatMap((entry, index) => {
    if (!entry || typeof entry !== 'object') return [];

    const record = entry as Partial<BookmarkType>;

    // 验证并规范化 URL
    const url = typeof record.url === 'string' ? normalizeHttpUrl(record.url) : null;
    if (!url) return [];

    // 确保 ID 存在
    const id = typeof record.id === 'string' ? record.id : `bookmark-${index}`;

    // 验证颜色
    const color = BOOKMARK_COLORS.includes(record.color as BookmarkType['color'])
      ? (record.color as BookmarkType['color'])
      : 'yellow';

    // 验证 zIndex
    const zIndex =
      typeof record.zIndex === 'number' && Number.isFinite(record.zIndex)
        ? Math.max(1, Math.floor(record.zIndex))
        : index + 1;

    // 验证位置 (0-100)
    const x =
      typeof record.x === 'number' && Number.isFinite(record.x)
        ? clampNumber(record.x, 0, 100)
        : 10;
    const y =
      typeof record.y === 'number' && Number.isFinite(record.y)
        ? clampNumber(record.y, 0, 100)
        : 10;

    // 验证旋转角度
    const r = typeof record.r === 'number' && Number.isFinite(record.r) ? record.r : 0;

    return [{ id, url, x, y, r, zIndex, color }];
  });
};

/**
 * 清洗保存的站点数据
 * - 验证必填字段
 * - 规范化 URL
 * - 自动生成标题（如果缺失）
 */
export const sanitizeSavedSites = (value: unknown): SavedSite[] => {
  if (!Array.isArray(value)) return DEFAULT_SAVED_SITES;

  return value.flatMap((entry, index) => {
    if (!entry || typeof entry !== 'object') return [];

    const record = entry as Partial<SavedSite>;

    // 验证并规范化 URL
    const url = typeof record.url === 'string' ? normalizeHttpUrl(record.url) : null;
    if (!url) return [];

    // 生成标题（优先使用用户输入，其次使用域名）
    const title =
      typeof record.title === 'string' && record.title.trim()
        ? record.title
        : getDomain(url) || 'Bookmark';

    // 确保 ID 存在
    const id = typeof record.id === 'string' ? record.id : `site-${index}`;

    return [{ id, title, url }];
  });
};
