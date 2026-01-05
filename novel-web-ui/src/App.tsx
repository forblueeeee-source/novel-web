/**
 * 主应用组件
 * 重构版本 - 使用模块化组件和Hooks
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useAnimationControls,
} from 'framer-motion';
import {
  AlertTriangle,
  Coffee,
  FileDown,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';

// Types
import type { BookmarkType, SavedSite } from './types';

// Utils
import { cn } from './utils/cn';
import { normalizeHttpUrl, getDomain } from './utils/urlNormalizer';
import { sanitizeBookmarks, sanitizeSavedSites, getNextZIndex } from './utils/sanitizers';
import { getRandomPosition } from './utils/position';
import { generateUniqueId } from './utils/idGenerator';
import {
  KEYBOARD_LAYOUT,
  PATTERN_PAPER,
  BOOKMARK_COLORS,
  DEFAULT_BOOKMARKS,
  DEFAULT_SAVED_SITES,
} from './utils/constants';
import { novelApi } from './services/novelApi';

// Hooks
import { usePersistentState } from './hooks/usePersistentState';
import { useNovelScraper } from './hooks/useNovelScraper';

// Components
import { StickyNote } from './components/bookmark/StickyNote';
import { BookmarkBoard } from './components/bookmark/BookmarkBoard';
import { DeskControl } from './components/layout/DeskControl';
import { RetroKey } from './components/ui/RetroKey';

/**
 * 主应用：蒸汽朋克风格的网文爬虫界面
 */
export default function SteampunkTypewriter() {
  // URL 输入状态
  const [url, setUrl] = useState('');
  const [isInputError, setIsInputError] = useState(false);

  // UI 状态
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [isBoardOpen, setIsBoardOpen] = useState(false);
  const [activeKeys, setActiveKeys] = useState<Set<string>>(new Set());

  // 持久化数据
  const [bookmarks, setBookmarks] = usePersistentState<BookmarkType[]>(
    'steam-bookmarks',
    DEFAULT_BOOKMARKS,
    { sanitize: sanitizeBookmarks, version: 1 }
  );
  const [savedSites, setSavedSites] = usePersistentState<SavedSite[]>(
    'steam-saved',
    DEFAULT_SAVED_SITES,
    { sanitize: sanitizeSavedSites, version: 1 }
  );

  // 爬取任务管理（API 模式）
  const { status, progress, logs, startScrape, pause, reset, taskId } = useNovelScraper('api');
  const [isDownloading, setIsDownloading] = useState(false);

  // 动画控制器
  const paperControls = useAnimationControls();
  const inputControls = useAnimationControls();
  const notesRef = useRef<HTMLDivElement>(null);

  // 键盘动画效果（修复内存泄漏）
  useEffect(() => {
    let typeInterval: ReturnType<typeof setInterval> | undefined;
    const timeouts = new Set<ReturnType<typeof setTimeout>>();  // Track all timeouts

    if (status === 'running') {
      typeInterval = setInterval(() => {
        const chars = 'QWERTYUIOPASDFGHJKLZXCVBNM';
        const numKeys = Math.random() > 0.8 ? 2 : 1;
        const keysToPress = new Set<string>();

        for (let index = 0; index < numKeys; index += 1) {
          const char = chars[Math.floor(Math.random() * chars.length)];
          keysToPress.add(char);
        }
        if (Math.random() > 0.85) keysToPress.add('SPACE');

        setActiveKeys(keysToPress);
        
        // Clear previous timeout before creating new one
        const timeout = setTimeout(() => {
          setActiveKeys(new Set());
          timeouts.delete(timeout);  // Remove from tracking
        }, 120);
        timeouts.add(timeout);
      }, 150);
    }

    if (status !== 'running') {
      setActiveKeys(new Set());
    }

    return () => {
      if (typeInterval) clearInterval(typeInterval);
      // Clear all pending timeouts
      timeouts.forEach(clearTimeout);
      timeouts.clear();
    };
  }, [status]);

  /**
   * 启动爬取任务
   */
  const handleStart = async () => {
    const normalized = normalizeHttpUrl(url);
    const domain = normalized ? getDomain(normalized) : null;

    // 验证 URL
    if (!normalized || !domain || !domain.includes('.')) {
      setIsInputError(true);
      await inputControls.start({
        x: [0, -5, 5, -5, 5, 0],
        transition: { duration: 0.3 },
      });
      setTimeout(() => setIsInputError(false), 800);
      return;
    }

    // 规范化URL
    if (normalized !== url) setUrl(normalized);

    // 重置状态（如果之前已完成）
    if (status === 'waiting_confirm' || status === 'completed') {
      paperControls.set({ y: 0, opacity: 1 });
    }

    // 启动爬取
    await startScrape(normalized);
  };

  /**
   * 确认完成（弹出纸张）
   */
  const handleConfirm = async () => {
    if (status !== 'waiting_confirm') return;
    if (!taskId) {
      alert('Download failed: missing task id.');
      return;
    }
    setIsDownloading(true);
    await paperControls.start({
      y: -600,
      opacity: 0,
      transition: { duration: 0.8, ease: 'backIn' },
    });
    try {
      const { blob, filename } = await novelApi.downloadFile(taskId);
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename || `novel-${taskId}.epub`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      alert('Manuscript Extracted.');
    } catch (error) {
      console.error('[download] failed:', error);
      alert('Download failed. Please retry.');
    } finally {
      setIsDownloading(false);
    }
    handleReset();
  };

  /**
   * 重置界面与纸张状态
   */
  const handleReset = useCallback(() => {
    reset();
    paperControls.set({ y: 0, opacity: 1 });
  }, [paperControls, reset]);

  const addBookmark = useCallback((newUrl: string) => {
    const normalized = normalizeHttpUrl(newUrl);
    if (!normalized) return;

    setBookmarks((current) => {
      const nextZIndex = getNextZIndex(current);
      return [
        ...current,
        {
          id: generateUniqueId(),  // ← 使用唯一ID生成器
          url: normalized,
          ...getRandomPosition(),
          zIndex: nextZIndex,
          color: BOOKMARK_COLORS[Math.floor(Math.random() * BOOKMARK_COLORS.length)],
        },
      ];
    });
  }, [setBookmarks]);

  /**
   * 更新书签位置
   */
  const updateBookmarkPosition = useCallback((id: string, x: number, y: number) => {
    setBookmarks((current) =>
      current.map((note) => (note.id === id ? { ...note, x, y } : note))
    );
  }, [setBookmarks]);

  /**
   * 置顶书签
   */
  const bringBookmarkToFront = useCallback((id: string) => {
    setBookmarks((current) => {
      const nextZIndex = getNextZIndex(current);
      return current.map((note) =>
        note.id === id ? { ...note, zIndex: nextZIndex } : note
      );
    });
  }, [setBookmarks]);

  /**
   * 点击书签填充URL
   */
  const handleNoteClick = useCallback((noteUrl: string) => {
    const normalized = normalizeHttpUrl(noteUrl);
    if (normalized) setUrl(normalized);
  }, []);

  /**
   * 删除书签
   */
  const handleDeleteNote = useCallback((id: string) => {
    setBookmarks((current) => current.filter((entry) => entry.id !== id));
  }, [setBookmarks]);

  return (
    <div className="w-full h-screen bg-[#1a110a] overflow-hidden relative flex flex-col items-center justify-end pb-12 font-serif select-none">
      {/* Layer 0: Image Background */}
      <div
        className="absolute inset-0 z-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/desk-bg.jpg')" }}
      />
      <div className="absolute inset-0 z-0 bg-gradient-to-b from-black/20 via-transparent to-black/50" />

      {/* 书签管理面板 */}
      <BookmarkBoard
        isOpen={isBoardOpen}
        onClose={() => setIsBoardOpen(false)}
        savedSites={savedSites}
        setSavedSites={setSavedSites}
      />

      {/* 添加书签模态框 */}
      <AnimatePresence>
        {isNoteModalOpen && (
          <div
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/60"
            onClick={() => setIsNoteModalOpen(false)}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              onClick={(event) => event.stopPropagation()}
              className="w-96 h-64 bg-[#fdfaf5] shadow-2xl p-6 rotate-1 relative"
              style={{ boxShadow: '10px 20px 50px rgba(0,0,0,0.5)' }}
            >
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-24 h-6 bg-[#d4c5b0]/60 -rotate-1 shadow-sm backdrop-blur-sm" />
              <h3 className="font-serif font-bold text-xl mb-4 text-[#3e2723]">Create Memo</h3>
              <input
                autoFocus
                className="w-full bg-transparent border-b-2 border-[#8b5e3c] p-2 font-serif outline-none text-lg text-[#3e2723] placeholder-[#d7ccc8]"
                placeholder="Address..."
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  const target = event.target as HTMLInputElement;
                  if (target.value.trim()) {
                    addBookmark(target.value.trim());
                    setIsNoteModalOpen(false);
                  }
                }}
              />
              <div className="absolute bottom-4 right-4 text-[#8b5e3c] text-xs font-bold">
                ROYAL STATIONERY
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 便签层 */}
      <div className="absolute inset-0 z-10 pointer-events-none" ref={notesRef}>
        {bookmarks.map((bookmark) => (
          <StickyNote
            key={bookmark.id}
            data={bookmark}
            onClick={handleNoteClick}
            onDelete={handleDeleteNote}
            onUpdatePosition={updateBookmarkPosition}
            containerRef={notesRef}
            isInteractive={status !== 'running'}
            onBringToFront={bringBookmarkToFront}
          />
        ))}
      </div>

      {/* 主打字机区域 */}
      <div className="relative z-20 flex flex-col items-center scale-90 md:scale-100">
        {/* 纸卷 */}
        <div className="absolute bottom-[85%] left-1/2 -translate-x-1/2 w-[500px] flex justify-center z-10">
          <motion.div
            animate={paperControls}
            className="w-[420px] bg-[#fdfbf7] shadow-xl flex flex-col-reverse relative"
            style={{
              height: `${Math.max(80, progress * 3.5)}px`,
              backgroundImage: PATTERN_PAPER,
              transformOrigin: 'bottom',
            }}
          >
            <div className="absolute top-0 left-0 right-0 h-10 bg-gradient-to-b from-[#1a110a]/20 to-transparent pointer-events-none" />
            <div className="p-8 w-full h-full overflow-hidden flex flex-col justify-end text-sm font-mono text-[#3e2723] leading-relaxed">
              {logs.slice(-12).map((line, index) => (
                <div key={index} className="opacity-90">{`>> ${line}`}</div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* 打字机主体 (Pure CSS Wood Grain Edition) */}
        <div
          className="relative z-20 pointer-events-auto w-[95%] max-w-[720px] rounded-3xl p-4 md:p-6 flex flex-col items-center shadow-[0_30px_60px_black]"
          style={{
            backgroundColor: '#2a1205',
            backgroundImage: `
              linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.04) 18%, transparent 38%, rgba(0,0,0,0.35) 100%),
              linear-gradient(90deg, rgba(255,255,255,0.03) 0%, transparent 28%, rgba(0,0,0,0.18) 58%, transparent 82%, rgba(255,255,255,0.03) 100%),
              repeating-linear-gradient(0deg, rgba(0,0,0,0.26) 0px, rgba(0,0,0,0.26) 1px, transparent 2px, transparent 8px),
              repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0px, rgba(0,0,0,0.12) 2px, transparent 4px, transparent 22px),
              linear-gradient(180deg, #5b351b 0%, #3a1d0c 55%, #1a0b05 100%)
            `,
            boxShadow:
              '0 25px 0 #0d0502, 0 40px 60px rgba(0,0,0,0.9), inset 0 2px 5px rgba(255,255,255,0.15), inset 0 -2px 10px rgba(0,0,0,0.5)',
          }}
        >
          <div className="absolute -top-5 w-[90%] h-10 bg-gradient-to-b from-[#111] to-[#000] rounded-full shadow-lg z-20 flex items-center justify-between px-1">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fcd34d] to-[#b45309] shadow-[inset_0_2px_5px_rgba(255,255,255,0.4),0_2px_5px_black] border border-[#78350f]" />
            <div className="w-full h-2 bg-[#222] rounded-full mx-2 shadow-[inset_0_1px_2px_rgba(255,255,255,0.1)]" />
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fcd34d] to-[#b45309] shadow-[inset_0_2px_5px_rgba(255,255,255,0.4),0_2px_5px_black] border border-[#78350f]" />
          </div>

          <motion.div
            animate={inputControls}
            className={cn(
              'w-full max-w-[540px] h-20 md:h-24 rounded-lg border-[3px] border-[#5c3a21] p-3 relative overflow-hidden flex flex-col justify-center shadow-[inset_0_0_30px_black]',
              isInputError ? 'border-red-900' : ''
            )}
            style={{ backgroundColor: '#1a0b06' }}
          >
            <div className="relative z-20 flex items-center gap-3 border-b border-[#8b5e3c]/20 pb-2">
              <Coffee className={cn('w-5 h-5 transition-colors shrink-0', isInputError ? 'text-red-500' : 'text-[#c5a059]')} />
              <input
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setIsInputError(false);
                }}
                onKeyDown={(event) => event.key === 'Enter' && handleStart()}
                placeholder="ENTER TELEGRAPH ADDRESS..."
                className="bg-transparent border-none outline-none text-[#deb887] font-mono text-lg md:text-xl w-full placeholder-[#5d4037] uppercase tracking-widest"
                disabled={status === 'running'}
              />
              {isInputError && <AlertTriangle className="text-red-700 animate-pulse" />}
            </div>
            <div className="mt-2 w-full h-1.5 bg-[#0d0502] rounded-full relative overflow-hidden">
              <motion.div
                className="h-full bg-[#c5a059] shadow-[0_0_10px_#b8860b]"
                animate={{ width: `${progress}%` }}
              />
            </div>
          </motion.div>

          <div
            className="mt-6 rounded-xl px-2 py-6 md:p-8 w-full flex flex-col items-center gap-4 relative shadow-[inset_0_5px_15px_black]"
            style={{
              backgroundColor: '#1f0d06',
              backgroundImage: `
                linear-gradient(180deg, rgba(255,255,255,0.06) 0%, transparent 30%, rgba(0,0,0,0.45) 100%),
                repeating-linear-gradient(0deg, rgba(0,0,0,0.2) 0px, rgba(0,0,0,0.2) 1px, transparent 2px, transparent 7px),
                repeating-linear-gradient(0deg, rgba(0,0,0,0.1) 0px, rgba(0,0,0,0.1) 2px, transparent 3px, transparent 18px),
                linear-gradient(180deg, #2a1409 0%, #1a0b05 100%)
              `,
              border: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            <div className="scale-75 md:scale-100 origin-top flex flex-col gap-3 items-center">
              {KEYBOARD_LAYOUT.map((row, i) => (
                <div key={i} className="flex gap-2" style={{ marginLeft: i * 15 }}>
                  {row.map((key) => (
                    <RetroKey key={key} label={key} isPressed={activeKeys.has(key)} />
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-2 md:mt-4 flex items-center gap-4 md:gap-6 scale-90 md:scale-100">
              <RetroKey
                icon={<FileDown />}
                color="ivory"
                onClick={handleConfirm}
                size="lg"
                isPressed={false}
                disabled={status !== 'waiting_confirm' || isDownloading}
              />
              <RetroKey
                label=""
                icon={status === 'running' ? <Pause /> : <Play />}
                color={status === 'running' ? 'ivory' : 'green'}
                onClick={status === 'running' ? pause : handleStart}
                size="space"
                isPressed={activeKeys.has('SPACE')}
              />
              <RetroKey icon={<Trash2 />} color="red" onClick={handleReset} size="lg" isPressed={false} />
            </div>
          </div>
        </div>
      </div>

      {/* 桌面控制器 */}
      <DeskControl
        onOpenNoteModal={() => setIsNoteModalOpen(true)}
        isBoardOpen={isBoardOpen}
        toggleBoard={() => setIsBoardOpen((current) => !current)}
      />
    </div>
  );
}
