/**
 * 书签管理面板组件
 * 展示和管理持久化的书签列表
 */
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Feather, Sprout, Trash2, X } from 'lucide-react';
import type { SavedSite } from '../../types';
import { PATTERN_GRUNGE, PATTERN_PAPER } from '../../utils/constants';
import { normalizeHttpUrl, getDomain, openSafeUrl } from '../../utils/urlNormalizer';
import { SiteIcon } from '../ui/SiteIcon';

interface BookmarkBoardProps {
  isOpen: boolean;
  onClose: () => void;
  savedSites: SavedSite[];
  setSavedSites: React.Dispatch<React.SetStateAction<SavedSite[]>>;
}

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
      { id: Date.now().toString(), url: normalized, title },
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
            initial={{ scale: 0.8, opacity: 0, rotateX: 18 }}
            animate={{ scale: 1, opacity: 1, rotateX: 0 }}
            exit={{ scale: 0.8, opacity: 0, rotateX: 18 }}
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
              className="absolute inset-2 bg-[#eaddcf] rounded-lg shadow-inner flex overflow-hidden"
              style={{ backgroundImage: PATTERN_PAPER, backgroundSize: '100% 24px' }}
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

              <div className="flex-1 p-10 pr-12 relative flex flex-col border-r border-[#d3c4a9]/50">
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

                  <div className="relative group">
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

              <div className="flex-1 p-10 pl-12 relative flex flex-col">
                <div className="absolute top-0 right-0 w-16 h-16 border-t-4 border-r-4 border-[#8c7b6c]/30 rounded-tr-3xl pointer-events-none" />

                <div className="flex justify-between items-center mb-6 pb-2 border-b border-[#2c1a12]/20">
                  <div className="flex items-center gap-2">
                    <BookOpen className="text-[#5c4d3c] w-6 h-6" />
                    <h3 className="font-serif font-bold text-xl text-[#2c1a12]">
                      Saved Coordinates
                    </h3>
                  </div>
                  <button
                    onClick={onClose}
                    aria-label="Close bookmark board"
                    className="text-[#8c7b6c] hover:text-[#2c1a12] transition-colors"
                  >
                    <X />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto pr-2 space-y-3">
                  {savedSites.length === 0 ? (
                    <div className="text-center mt-20 text-[#8c7b6c] italic font-serif">
                      Empty pages...
                    </div>
                  ) : (
                    savedSites.map((site) => (
                      <motion.div
                        layout
                        key={site.id}
                        whileHover={{ x: -2, scale: 1.01 }}
                        onClick={() => openSafeUrl(site.url)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') openSafeUrl(site.url);
                        }}
                        role="button"
                        tabIndex={0}
                        aria-label={`Open ${site.title}`}
                        className="relative bg-[#dfd3c3] border border-[#c5b5a0] p-3 rounded-sm shadow-sm cursor-pointer flex items-center gap-4 group transition-all"
                        style={{ boxShadow: '1px 1px 3px rgba(0,0,0,0.1)' }}
                      >
                        <div className="absolute left-0 top-0 bottom-0 w-2 border-r border-dashed border-[#c5b5a0]" />
                        <div className="ml-3">
                          <SiteIcon url={site.url} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-serif font-bold text-[#2c1a12] text-base truncate group-hover:text-[#5c4d3c] transition-colors">
                            {site.title}
                          </div>
                          <div className="font-mono text-[10px] text-[#8c7b6c] truncate">
                            {site.url}
                          </div>
                        </div>
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            setSavedSites((current) =>
                              current.filter((entry) => entry.id !== site.id)
                            );
                          }}
                          aria-label={`Delete ${site.title}`}
                          className="opacity-0 group-hover:opacity-100 text-[#8c7b6c] hover:text-[#7f1d1d] transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      </motion.div>
                    ))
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
