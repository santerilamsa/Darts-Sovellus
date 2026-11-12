import React, { useEffect, useState } from 'react';
import { Sparkles, Trophy, X } from 'lucide-react';
import confetti from 'canvas-confetti';

interface Celebration180Props {
  playerName: string;
  onDismiss: () => void;
  language?: 'fi' | 'en';
}

export const Celebration180: React.FC<Celebration180Props> = ({
  playerName,
  onDismiss,
  language = 'fi'
}) => {
  const isFi = language === 'fi';
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // Launch energetic confetti burst with emerald & gold palette
    try {
      // First burst from center
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.5 },
        colors: ['#00C896', '#10B981', '#34D399', '#F59E0B', '#FBBF24', '#FFFFFF'],
        ticks: 200,
        gravity: 0.9,
        scalar: 1.2
      });

      // Side cannons for dynamic excitement
      const timerLeft = setTimeout(() => {
        confetti({
          particleCount: 60,
          angle: 60,
          spread: 55,
          origin: { x: 0, y: 0.65 },
          colors: ['#00C896', '#F59E0B', '#FFFFFF']
        });
        confetti({
          particleCount: 60,
          angle: 120,
          spread: 55,
          origin: { x: 1, y: 0.65 },
          colors: ['#00C896', '#F59E0B', '#FFFFFF']
        });
      }, 250);

      // Auto dismiss after 2.6 seconds
      const dismissTimer = setTimeout(() => {
        setVisible(false);
        setTimeout(onDismiss, 300);
      }, 2600);

      return () => {
        clearTimeout(timerLeft);
        clearTimeout(dismissTimer);
      };
    } catch {
      // fallback
    }
  }, [onDismiss]);

  const handleManualClose = () => {
    setVisible(false);
    setTimeout(onDismiss, 150);
  };

  return (
    <div
      onClick={handleManualClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md transition-opacity duration-300 cursor-pointer ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      role="dialog"
      aria-label="180 Celebration"
      data-keep-dark // [AI] pysyy tummana myös vaaleassa teemassa (ks. index.css)
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-md w-full rounded-3xl bg-gradient-to-b from-[#16202A] via-[#111722] to-[#0A0E15] border-2 border-[#00C896]/60 p-7 md:p-9 text-center shadow-2xl shadow-[#00C896]/20 animate-celebration-180"
      >
        {/* Glow behind 180 */}
        <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-64 h-32 bg-[#00C896]/25 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-48 h-24 bg-amber-500/20 rounded-full blur-2xl pointer-events-none" />

        {/* Close button */}
        <button
          type="button"
          onClick={handleManualClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
          title={isFi ? 'Sulje' : 'Close'}
        >
          <X className="w-4 h-4" />
        </button>

        {/* Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00C896]/15 border border-[#00C896]/40 text-[#00C896] text-xs font-black tracking-widest uppercase mb-4">
          <Sparkles className="w-3.5 h-3.5 animate-spin" />
          <span>{isFi ? 'TÄYDELLINEN 180!' : 'ONE HUNDRED AND EIGHTY!'}</span>
        </div>

        {/* Huge 180 typography */}
        <div className="relative my-2 select-none">
          <div className="text-8xl md:text-9xl font-black font-mono tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white via-emerald-200 to-[#00C896] drop-shadow-[0_10px_20px_rgba(0,200,150,0.5)] leading-none">
            180
          </div>
          <div className="text-xs uppercase font-extrabold tracking-[0.3em] text-amber-400 mt-2 flex items-center justify-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>MAXIMUM • 3x TRIPLE 20</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
        </div>

        {/* Player callout */}
        <div className="mt-5 pt-4 border-t border-white/10">
          <p className="text-sm text-zinc-300">
            <span className="font-bold text-white text-base">{playerName}</span>{' '}
            {isFi ? 'heitti maksimipisteet!' : 'hit the maximum!'}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            {isFi ? 'Napauta ruutua jatkaaksesi peliä' : 'Tap anywhere to continue'}
          </p>
        </div>
      </div>
    </div>
  );
};
