/**
 * 便签组件（可拖拽的书签卡片）
 */
import React, { memo, useRef } from 'react';
import { motion, useMotionValue } from 'framer-motion';
import { X } from 'lucide-react';
import type { BookmarkType } from '../../types';
import { cn } from '../../utils/cn';
import { clampNumber } from '../../utils/sanitizers';

interface StickyNoteProps {
  data: BookmarkType;
  onClick: (url: string) => void;
  onDelete: (id: string) => void;
  onUpdatePosition: (id: string, x: number, y: number) => void;
  containerRef: React.RefObject<HTMLDivElement>;
  isInteractive: boolean;
  onBringToFront: (id: string) => void;
}

// 使用 memo 优化渲染性能
export const StickyNote = memo<StickyNoteProps>(({
  data,
  onClick,
  onDelete,
  onUpdatePosition,
  containerRef,
  isInteractive,
  onBringToFront,
}) => {
  const colors = {
    yellow: 'bg-[#fefce8] border-yellow-200 text-yellow-900',
    pink: 'bg-[#fff1f2] border-red-200 text-red-900',
    blue: 'bg-[#eff6ff] border-blue-200 text-blue-900',
  };

  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const noteRef = useRef<HTMLDivElement | null>(null);

  const handleDragEnd = () => {
    if (!containerRef.current || !noteRef.current) {
      dragX.set(0);
      dragY.set(0);
      return;
    }

    const parentRect = containerRef.current.getBoundingClientRect();
    const noteRect = noteRef.current.getBoundingClientRect();
    const safeWidth = Math.max(parentRect.width, 1);
    const safeHeight = Math.max(parentRect.height, 1);
    const maxX = Math.max(safeWidth - noteRect.width, 0);
    const maxY = Math.max(safeHeight - noteRect.height, 0);
    const clampedLeft = clampNumber(noteRect.left - parentRect.left, 0, maxX);
    const clampedTop = clampNumber(noteRect.top - parentRect.top, 0, maxY);
    const nextX = clampNumber((clampedLeft / safeWidth) * 100, 0, 100);
    const nextY = clampNumber((clampedTop / safeHeight) * 100, 0, 100);
    onUpdatePosition(data.id, nextX, nextY);
    dragX.set(0);
    dragY.set(0);
  };

  return (
    <motion.div
      ref={noteRef}
      drag={isInteractive}
      dragMomentum={false}
      dragConstraints={containerRef}
      initial={{ scale: 0 }}
      animate={{ scale: 1, rotate: data.r }}
      whileDrag={isInteractive ? { scale: 1.1, rotate: 0, cursor: 'grabbing' } : undefined}
      whileHover={isInteractive ? { scale: 1.05, cursor: 'grab' } : undefined}
      onDragEnd={handleDragEnd}
      onDragStart={() => {
        if (isInteractive) onBringToFront(data.id);
      }}
      onPointerDown={() => {
        if (isInteractive) onBringToFront(data.id);
      }}
      className={cn(
        'absolute w-44 h-44 p-4 shadow-[2px_4px_10px_rgba(0,0,0,0.2)] flex flex-col border transition-colors',
        colors[data.color],
        isInteractive ? 'pointer-events-auto' : 'pointer-events-none opacity-70'
      )}
      style={{
        left: `${data.x}%`,
        top: `${data.y}%`,
        zIndex: data.zIndex,
        x: dragX,
        y: dragY,
        backgroundImage: 'linear-gradient(rgba(0,0,0,0.03) 1px, transparent 1px)',
        backgroundSize: '100% 20px',
      }}
      aria-label={`Bookmark for ${data.url}`}
    >
      {/* 顶部胶带 */}
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-16 h-6 bg-white/40 rotate-1 backdrop-blur-sm shadow-sm" />
      
      {/* URL内容（可点击） */}
      <div
        onClick={() => {
          if (!isInteractive) return;
          onClick(data.url);
        }}
        className="flex-1 mt-2 font-mono text-sm break-all opacity-80 hover:opacity-100 hover:underline cursor-pointer leading-7"
        role="button"
        tabIndex={isInteractive ? 0 : -1}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && isInteractive) {
            onClick(data.url);
          }
        }}
      >
        {data.url}
      </div>

      {/* 底部元信息和删除按钮 */}
      <div className="flex justify-between items-center mt-2 pt-2 border-t border-black/10 opacity-50">
        <span className="text-[10px] font-serif">REF. NO.{data.id.slice(-3)}</span>
        <button
          onPointerDown={(event) => {
            event.stopPropagation();
            onDelete(data.id);
          }}
          aria-label="Delete bookmark"
          className="hover:text-red-600 transition-colors"
        >
          <X size={14} />
        </button>
      </div>
    </motion.div>
  );
});

StickyNote.displayName = 'StickyNote';
