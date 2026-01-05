/**
 * 书签管理面板组件
 * 展示和管理持久化的书签列表
 */
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Feather, Sprout, Trash2, X } from 'lucide-react';
import type { SavedSite } from '../../types';
import { PATTERN_GRUNGE, PATTERN_PAPER } from '../../utils/constants';
import { getDomain, normalizeHttpUrl, openSafeUrl } from '../../utils/urlNormalizer';
import { generateUniqueId } from '../../utils/idGenerator';
import { SiteIcon } from '../ui/SiteIcon';

interface BookmarkBoardProps {
  isOpen: boolean;
  onClose: () => void;
  savedSites: SavedSite[];
  setSavedSites: React.Dispatch<React.SetStateAction<SavedSite[]>>;
}

interface PhysicalBookmarkProps {
  site: SavedSite;
  onDelete: (id: string) => void;
}

const PhysicalBookmark = React.memo(({ site, onDelete }: PhysicalBookmarkProps) => {
  return (
    <motion.div
      layout
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -20, opacity: 0 }}
      whileHover={{ y: 8, zIndex: 50 }}
      role="button"
      tabIndex={0}
      aria-label={`Open ${site.title}`}
      onClick={() => openSafeUrl(site.url)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') openSafeUrl(site.url);
      }}
      className="group relative w-12 h-40 md:w-14 md:h-48 shrink-0 cursor-pointer"
      style={{ transformOrigin: 'top center' }}
    >
      <div
        className="absolute inset-0 bg-[#5a736a] shadow-[2px_5px_10px_rgba(0,0,0,0.3)] flex flex-col items-center pt-3 pb-8 overflow-hidden"
        style={{
          clipPath: 'polygon(0% 0%, 100% 0%, 100% 85%, 50% 100%, 0% 85%)',
          backgroundImage: PATTERN_GRUNGE,
          backgroundColor: '#5a736a',
        }}
      >
        <div
          className="absolute inset-1.5 border border-dashed border-[#e6d5b8]/40 rounded-t-sm"
          style={{ clipPath: 'polygon(0% 0%, 100% 0%, 100% 85%, 50% 98%, 0% 85%)' }}
        />

        <div className="w-2 h-2 rounded-full bg-[#3e2e22] shadow-[inset_0_1px_2px_black] mb-3 z-10" />

        <div className="mb-4 z-10 relative">
          <div
            className="absolute inset-[-4px] rounded-full border border-[#e6d5b8]/30 border-dashed animate-spin"
            style={{ animationDuration: '8s' }}
          />
          <SiteIcon
            url={site.url}
            className="w-8 h-8 border border-[#e6d5b8]/50 bg-[#e6d5b8]"
          />
        </div>

        <div className="flex-1 w-full flex justify-center overflow-hidden pb-4">
          <span
            className="text-[#e6d5b8] font-serif font-bold text-[10px] tracking-widest uppercase opacity-90 truncate"
            style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
          >
            {site.title}
          </span>
        </div>

        <Sprout className="absolute bottom-6 text-[#e6d5b8] opacity-20 w-12 h-12 -rotate-12" />
      </div>

      <button
        onClick={(event) => {
          event.stopPropagation();
          onDelete(site.id);
        }}
        aria-label={`Delete ${site.title}`}
        className="absolute -right-2 -bottom-2 w-6 h-6 bg-[#2c1a12] rounded-full flex items-center justify-center text-white shadow-md opacity-0 group-hover:opacity-100 transition-opacity z-50 border border-[#e6d5b8]/30"
      >
        <Trash2 size={12} />
      </button>
    </motion.div>
  );
});

PhysicalBookmark.displayName = 'PhysicalBookmark';

export const BookmarkBoard: React.FC<BookmarkBoardProps> = ({
  isOpen,
  onClose,
  savedSites,
  setSavedSites,
}) => {
  const [newUrl, setNewUrl] = useState('');

  const handleAddSite = () => {
    const normalized = normalizeHttpUrl(newUrl);
    if (!normalized) return;
    const title = getDomain(normalized)?.replace(/^www\./i, '') || 'Signal Lost';
    setSavedSites((current) => [
      ...current,
      { id: generateUniqueId(), url: normalized, title },  // ← 使用唯一ID生成器
    ]);
    setNewUrl('');
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ scale: 0.8, opacity: 0, rotateX: 16 }}
            animate={{ scale: 1, opacity: 1, rotateX: 0 }}
            exit={{ scale: 0.8, opacity: 0, rotateX: 16 }}
            transition={{ type: 'spring', duration: 0.6 }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="relative w-[900px] h-[580px] max-w-[92vw] max-h-[85vh]"
            style={{ perspective: '1000px' }}
          >
            <div
              className="absolute inset-0 bg-[#2f3e30] rounded-xl shadow-[0_30px_60px_rgba(0,0,0,0.8),inset_0_0_50px_rgba(0,0,0,0.7)] border-4 border-[#1a231b]"
              style={{ backgroundImage: PATTERN_GRUNGE }}
            />

            <div
              className="absolute inset-2 bg-[#dccfb8] rounded-lg shadow-inner flex overflow-hidden"
              style={{ backgroundImage: PATTERN_PAPER, backgroundSize: '100% 28px' }}
            >
              <div className="absolute left-1/2 top-0 bottom-0 w-16 -translate-x-1/2 z-20 bg-gradient-to-r from-black/5 via-[#2c1a12]/20 to-black/5 pointer-events-none mix-blend-multiply" />
              <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 z-20 bg-[#2c1a12]/20" />

              <div className="absolute left-1/2 top-[-10px] -translate-x-1/2 z-30">
                <div className="w-8 h-44 bg-[#6b8c85] rounded-b-full shadow-lg border border-[#4a635d] relative flex flex-col items-center pt-2 transition-transform duration-500 hover:translate-y-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#eaddcf] mb-2 shadow-inner" />
                  <div className="w-full h-full opacity-30" style={{ backgroundImage: PATTERN_GRUNGE }} />
                  <div className="absolute bottom-4 text-[#eaddcf] opacity-80 animate-pulse">
                    <Sprout size={16} />
                  </div>
                </div>
              </div>

              <div className="flex-1 p-10 pr-12 relative flex flex-col border-r border-[#2c1a12]/10">
                <div className="absolute top-0 left-0 w-16 h-16 border-t-4 border-l-4 border-[#8c7b6c]/30 rounded-tl-3xl pointer-events-none" />

                <div className="flex items-center gap-3 mb-8 opacity-80">
                  <Feather className="text-[#5c4d3c] w-8 h-8" />
                  <h2 className="font-serif font-bold text-3xl text-[#2c1a12] tracking-widest">
                    Journal
                  </h2>
                </div>

                <div className="flex-1 flex flex-col justify-center space-y-8">
                  <div className="text-[#5c4d3c] font-serif italic text-lg leading-relaxed">
                    "Record new coordinates discovered in the ether..."
                  </div>

                  <div className="relative">
                    <input
                      value={newUrl}
                      onChange={(event) => setNewUrl(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && handleAddSite()}
                      placeholder="https://..."
                      className="w-full bg-transparent border-b-2 border-[#8c7b6c] py-2 font-mono text-[#2c1a12] text-xl outline-none placeholder-[#b0a090] focus:border-[#2c1a12] transition-colors"
                      aria-label="Add new bookmark URL"
                    />
                  </div>

                  <button
                    onClick={handleAddSite}
                    className="self-start mt-4 px-6 py-2 bg-[#768a76] text-[#eaddcf] font-serif font-bold tracking-widest rounded-sm shadow-[2px_2px_0_#2f3e30] hover:translate-y-0.5 hover:shadow-none transition-all border border-[#2f3e30] flex items-center gap-2"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#eaddcf]" />
                    INSCRIBE
                  </button>
                </div>

                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[#8c7b6c] font-serif text-sm">
                  - 14 -
                </div>
              </div>

              <div className="flex-1 p-10 pl-12 relative flex flex-col bg-black/5">
                <div className="absolute top-0 right-0 w-16 h-16 border-t-4 border-r-4 border-[#8c7b6c]/30 rounded-tr-3xl pointer-events-none" />

                <div className="flex justify-between items-center mb-6 pb-2 border-b border-[#2c1a12]/20">
                  <div className="text-right">
                    <h3 className="font-serif font-bold text-xl text-[#2c1a12]">Archives</h3>
                    <div className="text-xs text-[#5c4d3c] font-mono">COLLECTION A-Z</div>
                  </div>
                  <button
                    onClick={onClose}
                    aria-label="Close bookmark board"
                    className="text-[#8c7b6c] hover:text-[#2c1a12] transition-colors"
                  >
                    <X />
                  </button>
                </div>

                <div className="absolute left-10 right-10 top-24 h-1 bg-[#bda88f] shadow-[inset_0_1px_1px_rgba(0,0,0,0.2)]" />

                <div className="flex-1 overflow-y-auto pr-2 pt-8">
                  {savedSites.length === 0 ? (
                    <div className="text-center mt-20 text-[#8c7b6c] italic font-serif border-2 border-dashed border-[#8c7b6c]/40 rounded-md py-12">
                      No markers placed yet...
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-start gap-4 md:gap-6">
                      {savedSites.map((site) => (
                        <PhysicalBookmark
                          key={site.id}
                          site={site}
                          onDelete={(id) =>
                            setSavedSites((current) =>
                              current.filter((entry) => entry.id !== id)
                            )
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[#8c7b6c] font-serif text-sm">
                  - 15 -
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
