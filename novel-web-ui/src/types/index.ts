/**
 * 核心类型定义
 * 整合了原本分散在各处的类型声明
 */

/**
 * 书签数据结构
 */
export type BookmarkType = {
  id: string;
  url: string;
  x: number; // 百分比位置 0-100
  y: number; // 百分比位置 0-100
  r: number; // 旋转角度
  zIndex: number;
  color: 'yellow' | 'blue' | 'pink';
};

/**
 * 保存的站点（书签面板中的持久化书签）
 */
export type SavedSite = {
  id: string;
  title: string;
  url: string;
};

/**
 * 应用全局状态
 */
export type AppStatus = 'idle' | 'running' | 'paused' | 'waiting_confirm' | 'completed' | 'error';

/**
 * 爬取任务状态（后端API返回）
 */
export type ScrapingTask = {
  taskId: string;
  url: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number; // 0-100
  createdAt: string;
  completedAt?: string;
  error?: string;
};

/**
 * 任务进度响应（后端API返回）
 */
export type TaskProgress = {
  taskId: string;
  status: ScrapingTask['status'];
  progress: number;
  logs?: string[];
  error?: string;
  lastEventId?: number;
};

/**
 * 启动爬取请求参数
 */
export type StartScrapingParams = {
  url: string;
  format?: 'epub' | 'txt';
};

/**
 * 带版本号的持久化数据包装
 * 用于LocalStorage数据迁移
 */
export type PersistedData<T> = {
  version: number;
  data: T;
};

/**
 * usePersistentState Hook 配置选项
 */
export type PersistentStateOptions<T> = {
  sanitize?: (value: unknown) => T;
  version?: number;
  migrate?: (oldData: unknown, oldVersion: number) => T;
};
