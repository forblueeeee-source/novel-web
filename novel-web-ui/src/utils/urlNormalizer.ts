/**
 * URL 处理和验证工具函数
 */

/**
 * 规范化 HTTP URL
 * - 自动添加 https:// 前缀
 * - 验证 URL 合法性
 * - 返回标准化后的 URL 或 null
 * 
 * @example
 * normalizeHttpUrl('google.com') // => 'https://google.com/'
 * normalizeHttpUrl('not a url') // => null
 */
export const normalizeHttpUrl = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;

  // 自动添加协议
  const normalized = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(normalized);
    // 只允许 http 和 https 协议
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
};

/**
 * 从 URL 中提取域名
 * 
 * @example
 * getDomain('https://www.google.com/search') // => 'www.google.com'
 */
export const getDomain = (value: string): string | null => {
  const normalized = normalizeHttpUrl(value);
  if (!normalized) return null;
  return new URL(normalized).hostname;
};

/**
 * 获取域名首字母（用于图标显示）
 * 
 * @example
 * getDomainInitial('https://www.google.com') // => 'G'
 * getDomainInitial('invalid') // => '?'
 */
export const getDomainInitial = (value: string): string => {
  const domain = getDomain(value);
  if (!domain) return '?';
  
  // 移除 www. 前缀
  const trimmed = domain.replace(/^www\./i, '');
  return trimmed.charAt(0).toUpperCase() || '?';
};

/**
 * 在新标签页中安全打开 URL
 * - 自动规范化 URL
 * - 添加安全属性（noopener, noreferrer）
 */
export const openSafeUrl = (value: string): void => {
  const normalized = normalizeHttpUrl(value);
  if (!normalized) return;
  window.open(normalized, '_blank', 'noopener,noreferrer');
};
