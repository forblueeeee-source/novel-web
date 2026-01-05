/**
 * 智能日志管理工具
 * 保留重要日志，避免关键信息丢失
 */

/**
 * 日志重要性级别
 */
export enum LogImportance {
  CRITICAL = 10,  // 错误、失败
  HIGH = 7,       // 警告
  MEDIUM = 5,     // 开始、完成、下载
  LOW = 3,        // 普通信息
}

/**
 * 重要日志的正则模式
 */
const IMPORTANT_PATTERNS = [
  { pattern: /^(错误|失败|Error|Failed)/i, importance: LogImportance.CRITICAL },
  { pattern: /^(警告|Warning)/i, importance: LogImportance.HIGH },
  { pattern: /^(开始爬取|完成|Completed|Starting)/i, importance: LogImportance.MEDIUM },
  { pattern: /下载第\s*\d+\s*章/,importance: LogImportance.LOW },
];

/**
 * 计算日志的重要性
 */
export function calculateLogImportance(log: string): LogImportance {
  for (const { pattern, importance } of IMPORTANT_PATTERNS) {
    if (pattern.test(log)) {
      return importance;
    }
  }
  return LogImportance.LOW;
}

/**
 * 智能截断日志，优先保留重要日志
 * @param logs - 当前日志数组
 * @param maxLines - 最大行数
 * @returns 截断后的日志数组
 */
export function smartTruncateLogs(logs: string[], maxLines: number): string[] {
  if (logs.length <= maxLines) {
    return logs;
  }

  // 分类日志
  const categorized = logs.map((log) => ({
    log,
    importance: calculateLogImportance(log),
  }));

  // 分离重要和普通日志
  const important = categorized.filter(
    (item) => item.importance >= LogImportance.MEDIUM
  );
  const normal = categorized.filter(
    (item) => item.importance < LogImportance.MEDIUM
  );

  // 保留所有重要日志 + 最新的普通日志
  const maxNormal = Math.max(0, maxLines - important.length);
  
  const result = [
    ...important.map((item) => item.log),
    ...normal.slice(-maxNormal).map((item) => item.log),
  ];

  // 按原始顺序排序（保持时间顺序）
  return result.sort((a, b) => logs.indexOf(a) - logs.indexOf(b));
}

/**
 * 导出日志为文本文件
 */
export function exportLogsAsFile(logs: string[], filename = 'scraping-logs.txt'): void {
  const content = logs.join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  
  URL.revokeObjectURL(url);
}
