/**
 * 时间处理工具函数
 * 处理后端时间戳的单位检测和转换
 */

/**
 * 智能解析时间戳（自动检测秒级或毫秒级）
 * @param timestamp - Unix时间戳（可能是秒或毫秒）
 * @returns Date对象
 */
export function parseBackendTimestamp(timestamp: number): Date {
  // 秒级时间戳的上限约为 10,000,000,000 (2286年11月)
  // 大于此值的视为毫秒级时间戳
  const isMilliseconds = timestamp > 10000000000;
  const milliseconds = isMilliseconds ? timestamp : timestamp * 1000;
  
  const date = new Date(milliseconds);
  
  // 验证日期有效性
  if (isNaN(date.getTime())) {
    console.error(`[TimeUtils] Invalid timestamp: ${timestamp}`);
    return new Date(); // fallback to current time
  }
  
  // 验证日期在合理范围内（2000年 - 2100年）
  const year = date.getFullYear();
  if (year < 2000 || year > 2100) {
    console.warn(
      `[TimeUtils] Suspicious date (${year}), timestamp may be in wrong unit: ${timestamp}`
    );
  }
  
  return date;
}

/**
 * 格式化时间戳为ISO字符串
 * @param timestamp - Unix时间戳
 * @returns ISO 8601格式字符串
 */
export function formatTimestamp(timestamp: number): string {
  return parseBackendTimestamp(timestamp).toISOString();
}

/**
 * 格式化为用户友好的相对时间
 * @param timestamp - Unix时间戳
 */
export function formatRelativeTime(timestamp: number): string {
  const date = parseBackendTimestamp(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return '刚刚';
  if (diffMin < 60) return `${diffMin}分钟前`;
  if (diffHour < 24) return `${diffHour}小时前`;
  if (diffDay < 7) return `${diffDay}天前`;
  
  return date.toLocaleDateString('zh-CN');
}
