/** @file Displays and dismisses the maximum-score celebration. Code provenance requires author verification. */

import React, { useEffect, useState } from 'react';
import { Sparkles, Trophy, X } from 'lucide-react';
import confetti from 'canvas-confetti';

interface Celebration180Props {
  playerName: string;
  onDismiss: () => void;
  language?: 'fi' | 'en';
}

/** Displays and dismisses the maximum-score celebration.  @remarks Code provenance requires author verification. */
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
        colors: ['#EEE8DC', '#5DB283', '#DB4B3C', '#2F7D52', '#E9DFC8'],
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
          colors: ['#EEE8DC', '#5DB283', '#DB4B3C']
        });
        confetti({
          particleCount: 60,
          angle: 120,
          spread: 55,
          origin: { x: 1, y: 0.65 },
          colors: ['#EEE8DC', '#5DB283', '#DB4B3C']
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

  /** Dismisses the celebration through its close control.  @remarks Code provenance requires author verification. */
  const handleManualClose = () => {
    setVisible(false);
    setTimeout(onDismiss, 150);
  };

  return (
    <div
      onClick={handleManualClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-hidden transition-opacity duration-300 cursor-pointer ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      role="dialog"
      aria-label="180 Celebration"
      data-keep-dark // [A] pysyy tummana myös vaaleassa teemassa (ks. index.css)
    >
      <div className="rays" aria-hidden="true" />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[36rem] h-[36rem] rounded-full bg-signal/25 blur-[120px] pointer-events-none" aria-hidden="true" />
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-md w-full rounded-2xl bg-panel border border-line-strong ring-gradient p-8 md:p-10 text-center animate-celebration-180 overflow-hidden"
      >
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-signal to-transparent" />

        {/* Close button */}
        <button
          type="button"
          onClick={handleManualClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-raised text-stone-400 hover:text-chalk transition-colors"
          title={isFi ? 'Sulje' : 'Close'}
        >
          <X className="w-4 h-4" />
        </button>

        {/* Badge */}
        <div className="eyebrow text-signal! text-glow mb-2">
          {isFi ? 'Maksimi' : 'Maximum'}
        </div>

        {/* Huge 180 typography */}
        <div className="relative my-2 select-none">
          <div className="text-[8rem] md:text-[10rem] font-display font-bold leading-[0.85] bg-gradient-to-b from-chalk-hi via-chalk to-signal bg-clip-text text-transparent drop-shadow-[0_10px_50px_color-mix(in_srgb,var(--color-signal)_60%,transparent)]">
            180
          </div>
          <div className="text-sm text-stone-400 mt-3">T20 · T20 · T20</div>
        </div>

        {/* Player callout */}
        <div className="mt-5 pt-4 border-t border-line">
          <p className="text-sm text-stone-300">
            <span className="font-medium text-chalk text-base">{playerName}</span>{' '}
            {isFi ? 'heitti maksimipisteet!' : 'hit the maximum!'}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">
            {isFi ? 'Napauta ruutua jatkaaksesi peliä' : 'Tap anywhere to continue'}
          </p>
        </div>
      </div>
    </div>
  );
};
