/**
 * 网文爬取管理 Hook
 * 封装了任务启动、进度查询、日志获取等逻辑
 */
import { useState, useCallback, useRef, useEffect } from 'react';
import type { AppStatus } from '../types';
import { novelApi } from '../services/novelApi';
import { LOG_LINES, MAX_LOG_LINES } from '../utils/constants';
import { smartTruncateLogs } from '../utils/logUtils';

export interface UseNovelScraperReturn {
  /** 当前状态 */
  status: AppStatus;
  /** 进度百分比 (0-100) */
  progress: number;
  /** 日志列表 */
  logs: string[];
  /** 错误信息 */
  error: Error | null;
  /** 启动爬取 */
  startScrape: (url: string) => Promise<void>;
  /** 暂停（API 模式会取消任务） */
  pause: () => void;
  /** 重置状态 */
  reset: () => void;
  /** 当前任务ID */
  taskId: string | null;
}

/**
 * 网文爬取管理 Hook
 * 
   * @param mode - 运行模式
   *   - 'mock': 纯前端模拟（默认，不调用后端）
   *   - 'api': 真实调用后端API
 * 
 * @example
 * const { status, progress, logs, startScrape } = useNovelScraper('api');
 * 
 * const handleStart = async () => {
 *   await startScrape('https://example.com/novel/123');
 * };
 */
export function useNovelScraper(mode: 'mock' | 'api' = 'mock'): UseNovelScraperReturn {
  const [status, setStatus] = useState<AppStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [lastEventId, setLastEventId] = useState(0);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // ✅ 在组件顶层声明ref，避免useEffect内调用useRef
  const lastEventIdRef = useRef(0);

  // 清理定时器
  const clearTimers = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  // 模拟模式：进度和日志动画
  useEffect(() => {
    if (mode !== 'mock' || status !== 'running') {
      clearTimers();
      return;
    }

    intervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setStatus('waiting_confirm');
          clearTimers();
          return 100;
        }

        // 随机添加日志
        if (Math.random() > 0.6) {
          setLogs((current) => [
            ...current,
            LOG_LINES[Math.floor(Math.random() * LOG_LINES.length)],
          ]);
        }

        return prev + 0.4;
      });
    }, 30);

    return clearTimers;
  }, [mode, status, clearTimers]);

  // API 模式：轮询后端进度（✅ 修复竞态条件）
  useEffect(() => {
    if (mode !== 'api' || !taskId || status !== 'running') {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      return;
    }

    // ✅ 同步当前lastEventId到ref
    lastEventIdRef.current = lastEventId;

    const pollProgress = async () => {
      try {
        // ✅ 使用ref.current而非state，避免触发新的useEffect
        const data = await novelApi.getTaskProgress(taskId, lastEventIdRef.current);

        setProgress(data.progress);

        if (data.logs && data.logs.length > 0) {
          // ✅ 使用智能截断，优先保留重要日志
          setLogs((current) => smartTruncateLogs([...current, ...(data.logs || [])], MAX_LOG_LINES));
        }
        
        // 更新lastEventId state和ref
        if (typeof data.lastEventId === 'number') {
          setLastEventId(data.lastEventId);
          lastEventIdRef.current = data.lastEventId;  // ✅ 同步更新ref
        }

        if (data.status === 'completed') {
          setStatus('waiting_confirm');
          clearTimers();
        } else if (data.status === 'failed') {
          setStatus('error');
          setError(new Error(data.error || 'Scraping failed'));
          clearTimers();
        } else if (data.status === 'cancelled') {
          setStatus('paused');
          setError(new Error(data.error || 'Scraping cancelled'));
          clearTimers();
        }
      } catch (err) {
        console.error('[useNovelScraper] Polling error:', err);
        setStatus('error');
        setError(err instanceof Error ? err : new Error('Unknown error'));
        clearTimers();
      }
    };

    // 立即执行一次
    pollProgress();

    // 每1秒轮询一次
    pollingRef.current = setInterval(pollProgress, 1000);

    return clearTimers;
  }, [mode, taskId, status, clearTimers]);  // ✅ 移除lastEventId依赖

  /**
   * 启动爬取
   */
  const startScrape = useCallback(
    async (url: string) => {
      setError(null);
      setProgress(0);
      setLogs([]);
      setLastEventId(0);

      if (mode === 'mock') {
        // 模拟模式：直接进入运行状态
        setStatus('running');
        return;
      }

      // API 模式：调用后端
      try {
        setStatus('running');
        const { taskId: newTaskId } = await novelApi.startScraping({ url, format: 'epub' });
        setTaskId(newTaskId);
      } catch (err) {
        console.error('[useNovelScraper] Start error:', err);
        setStatus('error');
        setError(err instanceof Error ? err : new Error('Failed to start scraping'));
      }
    },
    [mode]
  );

  /**
   * 暂停（API 模式会取消任务）
   */
  const pause = useCallback(() => {
    setStatus('paused');
    clearTimers();
    if (mode === 'api' && taskId) {
      void novelApi.cancelTask(taskId).catch((err) => {
        console.error('[useNovelScraper] Cancel error:', err);
        setError(err instanceof Error ? err : new Error('Failed to cancel scraping'));
      });
    }
  }, [clearTimers, mode, taskId]);

  /**
   * 重置
   */
  const reset = useCallback(() => {
    setStatus('idle');
    setProgress(0);
    setLogs([]);
    setError(null);
    setTaskId(null);
    setLastEventId(0);
    clearTimers();
  }, [clearTimers]);

  return {
    status,
    progress,
    logs,
    error,
    startScrape,
    pause,
    reset,
    taskId,
  };
}
