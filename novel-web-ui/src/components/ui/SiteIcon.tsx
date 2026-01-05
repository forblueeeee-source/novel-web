/**
 * 站点图标组件
 * 显示域名首字母，优先尝试加载favicon
 */
import React, { useState } from 'react';
import { cn } from '../../utils/cn';
import { getDomain, getDomainInitial } from '../../utils/urlNormalizer';

interface SiteIconProps {
  url: string;
  className?: string;
}

export const SiteIcon: React.FC<SiteIconProps> = ({ url, className }) => {
  const [iconLoadFailed, setIconLoadFailed] = useState(false);
  const initial = getDomainInitial(url);
  const domain = getDomain(url);
  
  // Use favicon API with fallback to letter display
  const faviconUrl = domain && !iconLoadFailed
    ? `https://www.google.com/s2/favicons?domain=${domain}&sz=64`
    : null;

  return (
    <div
      className={cn(
        "relative w-6 h-6 rounded-sm bg-[#eaddcf] border border-[#8c7b6c] flex items-center justify-center shadow-[inset_0_1px_2px_rgba(0,0,0,0.2)] shrink-0 overflow-hidden",
        className
      )}
      aria-label={`Site icon for ${url}`}
    >
      <span 
        className={cn(
          "text-[10px] font-serif text-[#5c4d3c] uppercase font-bold",
          faviconUrl && !iconLoadFailed ? "relative z-10" : "relative z-20"
        )}
      >
        {initial}
      </span>
      {faviconUrl ? (
        <img
          src={faviconUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover mix-blend-multiply opacity-90"
          onError={() => {
            // Fallback to letter display on error (CORS, 404, etc.)
            setIconLoadFailed(true);
          }}
        />
      ) : null}
    </div>
  );
};
