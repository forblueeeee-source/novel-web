/**
 * 带版本控制的持久化状态 Hook
 * 基于 LocalStorage 实现，支持数据迁移
 */
import { useState, useEffect } from 'react';
import type { PersistentStateOptions } from '../types';
import { PERSIST_DEBOUNCE_MS, DATA_VERSION } from '../utils/constants';

/**
 * 持久化状态 Hook
 * 
 * @param key - LocalStorage 键名
 * @param initialValue - 默认值
 * @param options - 配置选项
 * @param options.sanitize - 数据清洗函数
 * @param options.version - 当前数据版本号
 * @param options.migrate - 数据迁移函数
 * 
 * @example
 * const [bookmarks, setBookmarks] = usePersistentState(
 *   'bookmarks',
 *   DEFAULT_BOOKMARKS,
 *   {
 *     sanitize: sanitizeBookmarks,
 *     version: 2,
 *     migrate: (old, oldVersion) => {
 *       if (oldVersion === 1) return migrateV1ToV2(old);
 *       return old;
 *     }
 *   }
 * );
 */
export function usePersistentState<T>(
  key: string,
  initialValue: T,
  options?: PersistentStateOptions<T>
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const { sanitize, version = DATA_VERSION, migrate } = options || {};

  const [state, setState] = useState<T>(() => {
    try {
      if (typeof window === 'undefined') return initialValue;

      const item = window.localStorage.getItem(key);
      if (!item) return initialValue;

      const parsed = JSON.parse(item) as unknown;

      // 检查是否是新版本格式（带 version 字段）
      if (parsed && typeof parsed === 'object' && 'version' in parsed && 'data' in parsed) {
        const { version: storedVersion, data } = parsed as { version: number; data: unknown };

        // 如果版本不匹配且有迁移函数，执行迁移
        if (storedVersion !== version && migrate) {
          const migrated = migrate(data, storedVersion);
          return sanitize ? sanitize(migrated) : (migrated as T);
        }

        return sanitize ? sanitize(data) : (data as T);
      }

      // 旧版本数据（无版本号），尝试迁移
      if (migrate) {
        const migrated = migrate(parsed, 0);
        return sanitize ? sanitize(migrated) : (migrated as T);
      }

      return sanitize ? sanitize(parsed) : (parsed as T);
    } catch (error) {
      console.error(`[usePersistentState] Failed to load "${key}":`, error);
      return initialValue;
    }
  });

  // 防抖写入 LocalStorage
  useEffect(() => {
    try {
      if (typeof window === 'undefined') return;

      const timeout = window.setTimeout(() => {
        try {
          // 以新版本格式保存（带版本号）
          const dataToSave = {
            version,
            data: state,
          };
          window.localStorage.setItem(key, JSON.stringify(dataToSave));
        } catch (error) {
          console.error(`[usePersistentState] Failed to save "${key}":`, error);
        }
      }, PERSIST_DEBOUNCE_MS);

      return () => window.clearTimeout(timeout);
    } catch {
      return;
    }
  }, [key, state, version]);

  return [state, setState] as const;
}
