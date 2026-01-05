import { useState, useEffect } from 'react';
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion';
import { Play, Pause, Trash2, Plus, X, Link as LinkIcon } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- 工具函数 ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// 随机位置生成器 (避开中间打字机区域)
const getRandomPosition = () => {
  // 屏幕宽度分三块：左(0-25%)，右(75-100%)，中间留给打字机
  const side = Math.random() > 0.5 ? 'left' : 'right';
  const x = side === 'left'
    ? Math.random() * 20 + 2  // 左侧 2% ~ 22%
    : Math.random() * 20 + 78; // 右侧 78% ~ 98%

  const y = Math.random() * 70 + 10; // 高度 10% ~ 80%
  const r = Math.random() * 30 - 15; // 旋转角度
  return { x, y, r };
};

// 模拟日志
const LOG_LINES = [
  "Connecting to host...", "Handshaking SSL/TLS...", "GET /robots.txt - 200 OK",
  "Parsing DOM structure...", "Found 12 nested links...", "Downloading assets/image_01.jpg...",
  "Analyzing metadata...", "Warning: High latency...", "Retrying connection...",
  "Data stream buffered...", "Closing connection stream..."
];

const PATTERN_WOOD =
  "repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0, rgba(255,255,255,0.03) 3px, transparent 3px, transparent 12px)";
const PATTERN_PAPER =
  "repeating-linear-gradient(0deg, rgba(0,0,0,0.03) 0, rgba(0,0,0,0.03) 1px, transparent 1px, transparent 24px)";

type BookmarkType = { id: string; url: string; x: number; y: number; r: number; color: 'yellow' | 'pink' | 'blue' };

// --- 组件: 复古便签 (可交互) ---
const StickyNote = ({ data, onClick, onDelete }: { data: BookmarkType, onClick: (url: string) => void, onDelete: (id: string) => void }) => {
  const colors = {
    yellow: "bg-[#fefce8] text-yellow-900 border-yellow-200",
    pink: "bg-[#fff1f2] text-rose-900 border-rose-200",
    blue: "bg-[#eff6ff] text-blue-900 border-blue-200",
  };

  return (
    <motion.div
      drag
      dragMomentum={false} // 无惯性，像纸贴在桌上
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1, x: 0, y: 0, rotate: data.r }}
      whileHover={{ scale: 1.05, zIndex: 100, cursor: 'grab' }}
      whileDrag={{ scale: 1.1, zIndex: 100, cursor: 'grabbing', rotate: 0 }}
      className={cn(
        "absolute w-48 h-48 p-4 shadow-md flex flex-col pointer-events-auto border",
        colors[data.color]
      )}
      style={{
        left: `${data.x}%`,
        top: `${data.y}%`,
        boxShadow: '1px 2px 4px rgba(0,0,0,0.15)',
        // 纸张纹理
        backgroundImage: `linear-gradient(rgba(0,0,0,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.02) 1px, transparent 1px)`,
        backgroundSize: '20px 20px'
      }}
    >
      {/* 顶部胶带 */}
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-20 h-8 bg-white/40 rotate-1 backdrop-blur-[1px] shadow-sm border border-white/20" />

      <div onClick={() => onClick(data.url)} className="flex-1 mt-2 font-mono text-sm break-all leading-relaxed opacity-80 hover:opacity-100 transition-opacity">
        {data.url}
      </div>

      <div className="flex justify-between items-center mt-2 pt-2 border-t border-black/5">
        <span className="text-[10px] uppercase tracking-widest opacity-40 font-bold">NOTE #{data.id.slice(-3)}</span>
        <button
          onPointerDown={(e) => { e.stopPropagation(); onDelete(data.id); }}
          className="text-black/30 hover:text-red-500 transition-colors"
        >
          <X size={16} />
        </button>
      </div>
    </motion.div>
  );
};

// --- 组件: 机械圆形按键 ---
const TypewriterKey = ({ children, onClick, active, color = "default" }: any) => {
  return (
    <motion.button
      whileTap={{ scale: 0.9, y: 3 }}
      onClick={onClick}
      className={cn(
        "relative w-16 h-16 rounded-full flex items-center justify-center transition-all duration-100",
        "shadow-[0_6px_10px_rgba(0,0,0,0.4),0_2px_0_#1a1a1a]",
        "border-[3px] border-[#d1d5db]",
        active ? "translate-y-[2px] shadow-[0_2px_5px_rgba(0,0,0,0.4)]" : "",
        color === 'red' ? "bg-[#7f1d1d]" :
        color === 'green' ? "bg-[#14532d]" : "bg-[#27272a]"
      )}
    >
      <div className="absolute inset-2 rounded-full border border-white/10 bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />
      <div className={cn("text-gray-100 font-bold drop-shadow-md", color === 'default' ? "text-xl" : "text-white")}>
        {children}
      </div>
    </motion.button>
  )
}

// --- 组件: 独立控制器 (放在桌面右下角) ---
const DeskControl = ({ onAdd, onConfig }: any) => (
  <div className="absolute right-10 bottom-10 z-50 flex flex-col gap-4">
    <motion.div
      drag dragMomentum={false}
      className="bg-[#2c2c2c] p-4 rounded-lg shadow-2xl border border-white/10 flex flex-col items-center gap-4 w-24 cursor-grab active:cursor-grabbing"
    >
      {/* 装饰螺丝 */}
      <div className="absolute top-1 left-1 w-1.5 h-1.5 rounded-full bg-[#111] shadow-inner"/>
      <div className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#111] shadow-inner"/>

      <div className="text-[9px] tracking-[0.2em] text-gray-500 font-bold text-center border-b border-white/10 pb-1 w-full">SYSTEM</div>

      {/* 配置拨杆 */}
      <div className="flex flex-col items-center gap-1 group cursor-pointer" onClick={onConfig}>
        <div className="w-8 h-12 bg-black/40 rounded border border-white/5 relative">
          <motion.div className="w-full h-1/2 bg-gray-400 rounded-sm shadow-md border-b-2 border-gray-600" layoutId="switch" />
        </div>
        <span className="text-[8px] text-gray-400">CONFIG</span>
      </div>

      {/* 添加便签按钮 (红色印章) */}
      <div className="flex flex-col items-center gap-1">
        <motion.button
          onClick={onAdd}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="w-12 h-12 rounded-full bg-rose-800 border-4 border-rose-950 shadow-lg flex items-center justify-center text-rose-200"
        >
          <Plus size={20} />
        </motion.button>
        <span className="text-[8px] text-rose-800 font-bold">NEW MEMO</span>
      </div>
    </motion.div>
  </div>
)

// --- 主程序 ---
export default function VintageTypewriter() {
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'completed'>('idle');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkType[]>([
    { id: '1', url: 'https://github.com', ...getRandomPosition(), color: 'yellow' },
    { id: '2', url: 'https://dribbble.com', ...getRandomPosition(), color: 'blue' },
  ]);

  const paperControls = useAnimationControls();
  const rollerControls = useAnimationControls();

  // --- 逻辑 ---
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (status === 'running') {
      interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 100) {
            setStatus('completed');
            handleComplete();
            return 100;
          }
          if (Math.random() > 0.6) setLogs(p => [...p, LOG_LINES[Math.floor(Math.random() * LOG_LINES.length)]]);
          return prev + 0.3;
        });
      }, 50);
    }
    return () => clearInterval(interval);
  }, [status]);

  const handleStart = () => {
    if (!url) return;
    if (status === 'completed') { setProgress(0); setLogs([]); }
    setStatus('running');
    rollerControls.start({ rotateX: 360, transition: { repeat: Infinity, duration: 1, ease: "linear" } });
  };

  const handlePause = () => { setStatus('paused'); rollerControls.stop(); };

  const handleEject = async () => {
    rollerControls.start({ rotateX: 720, transition: { duration: 0.5 } });
    await paperControls.start({ y: -800, opacity: 0, rotate: Math.random() * 10 - 5, transition: { duration: 0.8, ease: "backIn" } });
    setStatus('idle'); setProgress(0); setLogs([]);
    paperControls.set({ y: 0, opacity: 1, rotate: 0 });
  };

  const handleComplete = async () => {
    rollerControls.stop();
    await paperControls.start({ y: -20, transition: { type: 'spring', stiffness: 100 } });
  };

  const addBookmark = () => {
    if(!url) return alert("Type a URL first!");
    const colors = ['yellow', 'pink', 'blue'] as const;
    setBookmarks([...bookmarks, {
      id: Date.now().toString(), url, ...getRandomPosition(), color: colors[Math.floor(Math.random()*3)]
    }]);
  };

  return (
    <div className="w-full h-screen bg-[#3e342b] overflow-hidden relative flex items-center justify-center font-mono select-none">
      <div className="absolute inset-0 opacity-60 pointer-events-none" style={{ backgroundImage: PATTERN_WOOD }} />

      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60 pointer-events-none z-10" />

      <div className="absolute inset-0 z-20 pointer-events-none">
        <AnimatePresence>
          {bookmarks.map(b => (
            <StickyNote key={b.id} data={b} onClick={setUrl} onDelete={(id) => setBookmarks(bookmarks.filter(x=>x.id!==id))} />
          ))}
        </AnimatePresence>
      </div>

      <div className="relative z-30 flex flex-col items-center">
        <div className="relative w-[600px] h-[350px] flex justify-center items-end overflow-hidden -mb-10 z-0">
          <motion.div
            animate={paperControls}
            className="w-[500px] bg-[#fdfaf5] shadow-xl text-gray-800 flex flex-col-reverse justify-start relative"
            style={{
              height: `${Math.max(60, progress * 4)}px`,
              boxShadow: '0 0 20px rgba(0,0,0,0.1)',
            }}
          >
            <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: PATTERN_PAPER }} />

            <div className="p-8 w-full h-full overflow-hidden flex flex-col justify-end font-mono text-xs md:text-sm leading-snug">
              <div className="text-center mb-4 opacity-50 border-b border-gray-300 pb-2 mx-10">{url || "WAITING FOR INPUT..."}</div>
              {logs.slice(-12).map((l, i) => (
                <motion.div initial={{opacity:0}} animate={{opacity:1}} key={i} className="whitespace-nowrap font-bold text-gray-700">
                  {`> ${l}`}
                </motion.div>
              ))}
              {status === 'running' && <div className="w-3 h-4 bg-black animate-pulse mt-1" />}
            </div>
          </motion.div>
        </div>

        <div className="relative w-[700px] bg-[#2f4f4f] rounded-[30px] shadow-[0_30px_60px_rgba(0,0,0,0.6),inset_0_2px_10px_rgba(255,255,255,0.2)] p-4 flex flex-col items-center z-10 border-b-[16px] border-[#1a2e2e]">
          <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-[620px] h-20 bg-gradient-to-b from-[#222] via-[#111] to-black rounded-full shadow-lg flex items-center justify-between px-4 z-20">
            <motion.div animate={rollerControls} className="w-16 h-16 bg-[#1a1a1a] rounded-full border-[6px] border-[#444] shadow-xl flex items-center justify-center">
              <div className="w-12 h-1 bg-[#555] rotate-45" />
            </motion.div>

            <div className="flex-1 h-full mx-4 opacity-30 bg-[repeating-linear-gradient(90deg,transparent,transparent_4px,#444_5px)]" />

            <motion.div animate={rollerControls} className="w-16 h-16 bg-[#1a1a1a] rounded-full border-[6px] border-[#444] shadow-xl flex items-center justify-center">
              <div className="w-12 h-1 bg-[#555] rotate-45" />
            </motion.div>
          </div>

          <div className="absolute top-0 left-10 right-10 h-20 bg-gradient-to-b from-white/10 to-transparent rounded-full pointer-events-none" />

          <div className="mt-10 mb-6 flex items-center justify-center">
            <div className="bg-[#1a2e2e] px-4 py-1 rounded border border-[#3f5f5f] shadow-inner">
              <span className="text-amber-500/80 font-serif tracking-[0.4em] text-sm font-bold">ROYAL CRAWLER</span>
            </div>
          </div>

          <div className="w-[500px] bg-[#223838] p-1 rounded-md shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)] border-b border-white/10 mb-8 relative">
            <div className="absolute -top-2 left-4 text-[9px] text-[#88a] font-bold tracking-widest bg-[#2f4f4f] px-2">SOURCE URL</div>
            <div className="flex items-center gap-3 px-4 py-3">
              <LinkIcon className="text-amber-100/50 w-5 h-5" />
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Type target address here..."
                className="bg-transparent border-none outline-none text-amber-50 font-mono text-lg w-full placeholder-amber-100/20"
                disabled={status !== 'idle'}
              />
            </div>
          </div>

          <div className="bg-[#1a1a1a] w-full max-w-[550px] p-6 rounded-[20px] shadow-[inset_0_5px_15px_rgba(0,0,0,1)] border-b-4 border-[#333] flex justify-between items-center gap-6 relative">
            <div className="flex gap-4">
              {status === 'running' ? (
                <TypewriterKey onClick={handlePause} color="default"><Pause size={20}/></TypewriterKey>
              ) : (
                <TypewriterKey onClick={handleStart} color="green"><Play size={20}/></TypewriterKey>
              )}
              <TypewriterKey onClick={handleEject} color="red"><Trash2 size={20}/></TypewriterKey>
            </div>

            <div className="flex-1 h-16 bg-[#111] rounded shadow-inner border border-[#333] relative overflow-hidden flex items-center px-2">
              <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,#222,#222_1px,transparent_1px,transparent_10px)] opacity-30" />
              <motion.div
                className="h-3 bg-amber-600 shadow-[0_0_10px_rgba(245,158,11,0.5)] rounded-full relative z-10"
                animate={{ width: `${progress}%` }}
              />
              <div className="absolute right-2 text-amber-500 font-mono text-xs z-20">{Math.floor(progress)}%</div>
            </div>

            <div className="flex gap-2">
              <div className="w-12 h-12 rounded-full bg-[#111] shadow-inner border border-[#333] flex items-center justify-center">
                <div className="w-8 h-[2px] bg-[#333]" />
              </div>
            </div>
          </div>

          <div className="h-4" />
        </div>
      </div>

      <DeskControl onAdd={addBookmark} onConfig={() => alert("Settings Panel")} />

    </div>
  );
}
