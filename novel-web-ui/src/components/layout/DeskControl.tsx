/**
 * 桌面控制器组件
 * 右下角的浮动控制面板
 */
import React from 'react';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { cn } from '../../utils/cn';
import { PATTERN_GRUNGE } from '../../utils/constants';

interface DeskControlProps {
  onOpenNoteModal: () => void;
  isBoardOpen: boolean;
  toggleBoard: () => void;
}

export const DeskControl: React.FC<DeskControlProps> = ({
  onOpenNoteModal,
  isBoardOpen,
  toggleBoard,
}) => (
  <div className="absolute right-10 bottom-10 z-30 flex flex-col gap-6">
    <motion.div
      drag
      dragMomentum={false}
      className="bg-[#1a110a] p-4 rounded-xl border-4 border-[#8b5e3c] shadow-[0_10px_30px_rgba(0,0,0,0.8)] flex flex-col items-center gap-4 w-28 cursor-grab active:cursor-grabbing"
      aria-label="Control panel"
    >
      <div className="text-[10px] font-serif font-bold text-[#deb887] tracking-[0.2em] border-b border-[#8b5e3c] pb-1 w-full text-center">
        CONTROLS
      </div>

      {/* 归档开关 */}
      <button
        onClick={toggleBoard}
        aria-label={isBoardOpen ? 'Close bookmark archive' : 'Open bookmark archive'}
        aria-pressed={isBoardOpen}
        className="cursor-pointer group flex flex-col items-center outline-none"
      >
        <div
          className="relative w-10 h-20 bg-[#0f0a05] rounded-full border-2 border-[#5c4033] shadow-inner flex justify-center overflow-hidden"
          style={{ perspective: '500px' }}
        >
          <div className="absolute inset-x-3 top-2 bottom-2 bg-black/50 rounded-full" aria-hidden="true" />
          <motion.div
            animate={{ y: isBoardOpen ? 4 : 40, rotateX: isBoardOpen ? -20 : 20 }}
            className="absolute w-8 h-8 z-10 left-1/2 -translate-x-1/2 origin-center"
          >
            <div
              className={cn(
                'w-full h-full rounded-full border-2 border-[#ffd700] shadow-[0_0_10px_rgba(255,215,0,0.3)] flex items-center justify-center transition-colors',
                isBoardOpen
                  ? 'bg-gradient-to-br from-[#ffd700] to-[#b8860b]'
                  : 'bg-gradient-to-br from-[#a9a9a9] to-[#696969]'
              )}
            >
              <div className="w-6 h-6 rounded-full border border-white/20" />
            </div>
          </motion.div>
        </div>
        <div className="text-[8px] text-[#8b5e3c] mt-2 font-serif font-bold">ARCHIVE</div>
      </button>

      <div className="w-full h-0.5 bg-[#8b5e3c]/30" />

      {/* 添加便签按钮 */}
      <button
        onClick={onOpenNoteModal}
        aria-label="Create new bookmark note"
        className="w-14 h-14 rounded-full bg-gradient-to-br from-[#b91c1c] to-[#7f1d1d] border-4 border-[#450a0a] shadow-[0_5px_10px_rgba(0,0,0,0.5)] active:translate-y-1 active:shadow-none transition-all flex items-center justify-center text-[#fecaca] group relative outline-none focus-visible:ring-2 focus-visible:ring-[#fecaca]"
      >
        <div
          className="absolute inset-0 rounded-full opacity-30 mix-blend-multiply"
          style={{ backgroundImage: PATTERN_GRUNGE }}
          aria-hidden="true"
        />
        <Plus size={24} strokeWidth={3} className="drop-shadow-md relative z-10" />
      </button>
    </motion.div>
  </div>
);
