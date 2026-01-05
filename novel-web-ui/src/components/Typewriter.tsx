import React from 'react';
import { RetroButton } from './ui/RetroButton';

interface TypewriterProps {
  onPause?: () => void;
  onDelete?: () => void;
  isPaused?: boolean;
  children?: React.ReactNode; // For the Paper
}

export const Typewriter: React.FC<TypewriterProps> = ({ 
  onPause, 
  onDelete, 
  isPaused,
  children 
}) => {
  return (
    <div className="relative w-full max-w-4xl mx-auto mt-[-100px] z-10">
      {/* The Paper Slot (Behind the roller) */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[90%] -z-10">
        {children}
      </div>

      {/* Roller / Platen */}
      <div className="w-[110%] ml-[-5%] h-24 bg-gradient-to-b from-gray-800 via-black to-gray-900 rounded-lg shadow-xl relative flex items-center justify-center border-t-4 border-gray-700">
         {/* Metallic shine */}
         <div className="absolute top-2 left-0 w-full h-1/2 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
      </div>

      {/* Main Body Chassis */}
      <div className="relative bg-gradient-to-b from-gray-900 to-black rounded-b-3xl shadow-2xl p-8 border-t-8 border-gray-800">
        {/* Keyboard Area */}
        <div className="bg-gray-800/50 p-6 rounded-xl border border-white/5 shadow-inner">
          
          {/* Decorative Keys Grid */}
          <div className="grid grid-cols-10 gap-2 mb-8 opacity-50 pointer-events-none">
             {[...Array(30)].map((_, i) => (
                <div key={i} className="w-10 h-10 rounded-full bg-ink border border-gray-600 shadow-retro"></div>
             ))}
          </div>

          {/* Functional Control Keys */}
          <div className="flex justify-center gap-12 mt-4 relative z-20">
            <div className="flex flex-col items-center gap-2">
               <RetroButton 
                 variant="primary" 
                 onClick={onPause}
                 className={isPaused ? "ring-2 ring-yellow-500" : ""}
               >
                 {isPaused ? "RESUME" : "PAUSE"}
               </RetroButton>
               <span className="text-white/50 text-xs font-typewriter">SPACE</span>
            </div>

            <div className="flex flex-col items-center gap-2">
               <RetroButton variant="danger" onClick={onDelete}>
                 EJECT
               </RetroButton>
               <span className="text-white/50 text-xs font-typewriter">DEL</span>
            </div>
          </div>
        </div>

        {/* Branding */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-highlight font-typewriter tracking-widest text-xl opacity-80">
          NOVEL-MATIC 3000
        </div>
      </div>
    </div>
  );
};
