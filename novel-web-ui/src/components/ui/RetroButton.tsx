import React from 'react';
// import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

interface RetroButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'danger' | 'default';
  shape?: 'round' | 'rect';
}

export const RetroButton: React.FC<RetroButtonProps> = ({ 
  className, 
  variant = 'default', 
  shape = 'round',
  children, 
  ...props 
}) => {
  const baseStyles = "relative active:scale-95 transition-all duration-75 flex items-center justify-center font-typewriter font-bold shadow-retro active:shadow-none active:translate-x-[2px] active:translate-y-[2px]";
  
  const variants = {
    primary: "bg-ink text-white border-2 border-gray-600 ring-1 ring-black",
    danger: "bg-red-800 text-white border-2 border-red-900",
    default: "bg-gray-200 text-ink border-2 border-gray-400",
  };

  const shapes = {
    round: "rounded-full w-12 h-12",
    rect: "rounded-sm px-4 py-2",
  };

  return (
    <button 
      className={twMerge(baseStyles, variants[variant], shapes[shape], className)}
      {...props}
    >
      <span className="relative z-10">{children}</span>
      {/* Glossy overlay for keycap feel */}
      {shape === 'round' && (
        <div className="absolute inset-0 rounded-full bg-gradient-to-br from-white/20 to-transparent pointer-events-none" />
      )}
    </button>
  );
};
