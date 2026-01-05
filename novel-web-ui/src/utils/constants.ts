/**
 * 全局常量定义
 */
import type { BookmarkType, SavedSite } from '../types';

/**
 * 模拟日志文案（打字机动画时随机显示）
 */
export const LOG_LINES = [
  'Igniting Boiler...',
  'Pressure: 120psi...',
  'Connecting Gears...',
  'Fetching Telegram...',
  'Decoding Morse...',
  'Printing Stream...',
];

/**
 * 最大日志行数（防止内存膨胀）
 */
export const MAX_LOG_LINES = 200;

/**
 * 键盘布局（蒸汽朋克打字机）
 */
export const KEYBOARD_LAYOUT = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

/**
 * CSS 纹理图案
 */
export const PATTERN_CARBON =
  'repeating-linear-gradient(45deg, rgba(255,255,255,0.06) 0, rgba(255,255,255,0.06) 2px, rgba(0,0,0,0.12) 2px, rgba(0,0,0,0.12) 4px)';
export const PATTERN_WOOD =
  'repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0, rgba(255,255,255,0.03) 3px, transparent 3px, transparent 12px)';
export const PATTERN_PAPER =
  'repeating-linear-gradient(0deg, rgba(0,0,0,0.03) 0, rgba(0,0,0,0.03) 1px, transparent 1px, transparent 24px)';
export const PATTERN_GRUNGE =
  'radial-gradient(circle at 20% 20%, rgba(0,0,0,0.2), transparent 55%), radial-gradient(circle at 80% 30%, rgba(0,0,0,0.2), transparent 55%)';

/**
 * 书签颜色枚举
 */
export const BOOKMARK_COLORS: BookmarkType['color'][] = ['yellow', 'blue', 'pink'];

/**
 * 默认书签数据
 */
export const DEFAULT_BOOKMARKS: BookmarkType[] = [
  {
    id: '1',
    url: 'https://dribbble.com',
    x: 10,
    y: 20,
    r: -3,
    zIndex: 1,
    color: 'blue',
  },
];

/**
 * 默认保存的站点
 */
export const DEFAULT_SAVED_SITES: SavedSite[] = [
  { id: '101', title: 'Google', url: 'https://google.com' },
];

/**
 * LocalStorage 持久化防抖时间（毫秒）
 */
export const PERSIST_DEBOUNCE_MS = 800;

/**
 * 数据版本号（用于 LocalStorage 迁移）
 */
export const DATA_VERSION = 1;
