/**
 * 后端 API 调用服务
 * 对接 Python 后端的爬虫系统
 */
import axios, { AxiosError } from 'axios';
import type { StartScrapingParams, TaskProgress, ScrapingTask } from '../types';

/**
 * Axios 实例配置
 * - baseURL: '/api' 会被 Vite 代理到 http://127.0.0.1:8000
 * - timeout: 30秒
 */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * API 错误处理
 */
const handleApiError = (error: unknown): never => {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<{ detail?: string }>;
    const message = axiosError.response?.data?.detail || axiosError.message;
    throw new Error(`API Error: ${message}`);
  }
  throw error;
};

/**
 * Novel 爬虫 API
 */
export const novelApi = {
  /**
   * 启动爬取任务
   * POST /api/jobs
   * 
   * @param params - 爬取参数
   * @returns 任务ID
   * 
   * @example
   * const { taskId } = await novelApi.startScraping({
   *   url: 'https://example.com/novel/123',
   *   format: 'epub'
   * });
   */
  async startScraping(params: StartScrapingParams): Promise<{ taskId: string }> {
    try {
      const response = await api.post<{ id: string }>('/jobs', {
        toc_url: params.url,
      });
      return { taskId: response.data.id };
    } catch (error) {
      return handleApiError(error);
    }
  },

  /**
   * 查询任务进度
   * GET /api/jobs/{taskId}
   * GET /api/jobs/{taskId}/events
   * 
   * @param taskId - 任务ID
   * @param afterId - 获取此ID之后的事件（增量获取）
   * @returns 任务进度信息
   * 
   * @example
   * const progress = await novelApi.getTaskProgress('task-123', 0);
   * console.log(`Progress: ${progress.progress}%`);
   */
  async getTaskProgress(taskId: string, afterId = 0): Promise<TaskProgress> {
    try {
      const [jobResponse, eventsResponse] = await Promise.all([
        api.get<{
          id: string;
          status: string;
          total_chapters?: number | null;
          completed_chapters?: number | null;
          error_message?: string | null;
        }>(`/jobs/${taskId}`),
        api.get<{ 
          events: Array<{ 
            id: number; 
            event_type: string; 
            payload: Record<string, unknown> 
          }> 
        }>(
          `/jobs/${taskId}/events`,
          { params: { after_id: afterId } }
        ),
      ]);

      const job = jobResponse.data;
      const total = job.total_chapters ?? 0;
      const completed = job.completed_chapters ?? 0;
      
      // 计算进度
      let progress = 0;
      if (total > 0) {
        progress = Math.min(100, (completed / total) * 100);
      } else if (job.status === 'completed') {
        progress = 100;
      }

      // ✅ 使用类型守卫验证status
      const { validateBackendStatus, validateProgress } = await import('../utils/typeGuards');
      const validatedStatus = validateBackendStatus(job.status);
      const validatedProgress = validateProgress(progress);

      // 提取日志事件
      const logs = eventsResponse.data.events
        .filter((event) => event.event_type === 'log')
        .map((event) => (typeof event.payload.message === 'string' ? event.payload.message : ''))
        .filter(Boolean);

      // ✅ 处理边界情况：空事件数组
      const lastEventId = eventsResponse.data.events.length > 0
        ? eventsResponse.data.events[eventsResponse.data.events.length - 1].id
        : afterId;

      // 如果返回空事件且afterId > 0，记录调试信息
      if (eventsResponse.data.events.length === 0 && afterId > 0) {
        console.debug(`[novelApi] No new events for task ${taskId} after ID ${afterId}`);
      }

      return {
        taskId: job.id,
        status: validatedStatus,
        progress: validatedProgress,
        logs,
        error: job.error_message ?? undefined,
        lastEventId,
      };
    } catch (error) {
      return handleApiError(error);
    }
  },

  /**
   * 获取任务历史
   * GET /api/jobs
   * 
   * @returns 任务列表
   */
  async getHistory(): Promise<ScrapingTask[]> {
    try {
      const response = await api.get<Array<{
        id: string;
        toc_url: string;
        status: ScrapingTask['status'];
        total_chapters?: number | null;
        completed_chapters?: number | null;
        created_at: number;
        updated_at: number;
        error_message?: string | null;
      }>>('/jobs');

      // ✅ 导入工具函数
      const { validateBackendStatus } = await import('../utils/typeGuards');
      const { formatTimestamp } = await import('../utils/timeUtils');

      return response.data.map((job) => {
        const total = job.total_chapters ?? 0;
        const completed = job.completed_chapters ?? 0;
        let progress = 0;
        if (total > 0) {
          progress = Math.min(100, (completed / total) * 100);
        } else if (job.status === 'completed') {
          progress = 100;
        }

        return {
          taskId: job.id,
          url: job.toc_url,
          status: validateBackendStatus(job.status),
          progress,
          createdAt: formatTimestamp(job.created_at),  // ✅ 智能时间戳解析
          completedAt: job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled'
            ? formatTimestamp(job.updated_at)  // ✅ 智能时间戳解析
            : undefined,
          error: job.error_message ?? undefined,
        };
      });
    } catch (error) {
      return handleApiError(error);
    }
  },

  /**
   * 下载生成的文件
   * GET /api/jobs/{taskId}/file
   * 
   * @param taskId - 任务ID
   * @returns 文件 Blob 和文件名
   * 
   * @example
   * const { blob, filename } = await novelApi.downloadFile('task-123');
   * const url = URL.createObjectURL(blob);
   * const a = document.createElement('a');
   * a.href = url;
   * a.download = filename || 'novel.epub';
   * a.click();
   */
  async downloadFile(taskId: string): Promise<{ blob: Blob; filename: string | null }> {
    try {
      const response = await api.get(`/jobs/${taskId}/file`, {
        responseType: 'blob',
      });
      const filename = getFilenameFromHeaders(response.headers['content-disposition']);
      return { blob: response.data, filename };
    } catch (error) {
      return handleApiError(error);
    }
  },

  /**
   * 取消爬取任务
   * POST /api/jobs/{taskId}/cancel
   * 
   * @param taskId - 任务ID
   * 
   * ✅ 乐观取消策略：
   * - 404错误视为成功（任务已不存在）
   * - 3秒超时避免长时间等待
   */
  async cancelTask(taskId: string): Promise<void> {
    try {
      await api.post(`/jobs/${taskId}/cancel`, {}, { 
        timeout: 3000  // ✅ 3秒超时
      });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        // ✅ 404表示任务不存在，视为取消成功
        if (error.response?.status === 404) {
          console.debug(`[novelApi] Task ${taskId} not found (404), assuming already cancelled or completed`);
          return;  // 成功返回
        }
        
        // ✅ 超时也视为可能成功（后端可能已收到请求）
        if (error.code === 'ECONNABORTED') {
          console.warn(`[novelApi] Cancel request timeout for task ${taskId}, may have succeeded`);
          return;  // 乐观返回
        }
      }
      
      // 其他错误才抛出
      return handleApiError(error);
    }
  },
};

const getFilenameFromHeaders = (contentDisposition?: string): string | null => {
  if (!contentDisposition) return null;
  const match = /filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i.exec(contentDisposition);
  if (!match) return null;
  const encoded = match[1] || match[2] || match[3];
  try {
    return decodeURIComponent(encoded.trim());
  } catch {
    return encoded.trim();
  }
};
