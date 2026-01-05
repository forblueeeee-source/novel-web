/**
 * 复古机械按键组件
 * 用于打字机键盘和控制按钮
 */
import React from 'react';
import { cn } from '../../utils/cn';

interface RetroKeyProps {
  label?: string;
  icon?: React.ReactNode;
  isPressed?: boolean;
  onClick?: () => void;
  color?: 'ivory' | 'dark' | 'red' | 'green' | 'amber';
  size?: 'sm' | 'lg' | 'space';
  disabled?: boolean;
}

export const RetroKey: React.FC<RetroKeyProps> = ({
  label,
  icon,
  isPressed,
  onClick,
  color = 'ivory',
  size = 'sm',
  disabled,
}) => {
  const sizeClasses =
    size === 'lg'
      ? 'w-16 h-16 rounded-full'
      : size === 'space'
        ? 'w-72 h-14 rounded-full'
        : 'w-12 h-12 rounded-full';

  const bgColors = {
    ivory: 'bg-[#fdfbf7] text-[#3e2723]',
    dark: 'bg-[#2c1a12] text-[#d7ccc8]',
    red: 'bg-[#7f1d1d] text-white',
    green: 'bg-[#14532d] text-white',
    amber: 'bg-[#b45309] text-white',
  };

  const ariaLabel = label || (icon ? 'Button' : 'Key');

  return (
    <div className={cn('relative group flex justify-center', size === 'space' ? 'w-72' : size === 'lg' ? 'w-16' : 'w-14')}>
      {/* 底座阴影 */}
      <div
        className={cn(
          'absolute bottom-0 w-[80%] h-[50%] bg-[#1a110a] shadow-[0_5px_10px_rgba(0,0,0,0.8)] z-0 transition-all duration-100',
          size === 'space' ? 'rounded-b-3xl' : 'rounded-b-full',
          isPressed ? 'h-[20%] translate-y-2 opacity-0' : ''
        )}
        style={{ left: '10%' }}
      />

      {/* 按键主体 */}
      <button
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          'relative z-10 flex items-center justify-center font-serif font-bold text-lg transition-all duration-75',
          sizeClasses,
          'border-[3px] border-[#a0785a] shadow-[0_0_0_1px_#42200b]',
          bgColors[color] || bgColors.ivory,
          isPressed
            ? 'translate-y-2 shadow-[inset_0_2px_5px_rgba(0,0,0,0.5)]'
            : disabled
              ? 'opacity-50 cursor-not-allowed translate-y-1 shadow-none'
              : 'shadow-[inset_0_1px_2px_rgba(255,255,255,0.6),0_4px_0_#3e2723,0_8px_10px_rgba(0,0,0,0.5)] hover:-translate-y-0.5'
        )}
      >
        {/* 高光效果 */}
        <div className="absolute inset-1 rounded-full bg-gradient-to-br from-transparent to-black/10 pointer-events-none" />
        <span className="drop-shadow-sm">{icon || label}</span>
      </button>
    </div>
  );
};
