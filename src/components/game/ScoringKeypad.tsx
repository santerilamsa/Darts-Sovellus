import React, { useState } from 'react';
import { Multiplier, DartThrow } from '../../types/darts';
import { createDartThrow } from '../../engine/scoring';
import { sounds } from '../../engine/audio';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import { Target, Calculator } from 'lucide-react';

interface ScoringKeypadProps {
  onThrow: (dart: DartThrow) => void;
  disabled?: boolean;
  language?: 'fi' | 'en';
}

export const ScoringKeypad: React.FC<ScoringKeypadProps> = ({
  onThrow,
  disabled = false,
  language = 'fi'
}) => {
  const [multiplier, setMultiplier] = useState<Multiplier>(1);
  const [inputMode, setInputMode] = useState<'keypad' | 'board'>('keypad');

  const handleThrow = (sector: number, mult: Multiplier) => {
    if (disabled) return;
    const dart = createDartThrow(sector, mult);

    // Audio cue
    sounds.playDartHit(dart.isDouble, dart.isTriple, dart.isBullseye);

    onThrow(dart);

    // Reset multiplier to single after throw for rapid consecutive entries
    if (multiplier !== 1) {
      setMultiplier(1);
    }
  };

  const handleKeypadNumber = (number: number) => {
    handleThrow(number, multiplier);
  };

  const isFi = language === 'fi';

  return (
    <div className="w-full min-w-0 flex flex-col gap-2 select-none">
      {/* Mode Switcher & Quick Shortcuts Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1 bg-[#111622] rounded-xl border border-[#1C263A]">
          <button
            type="button"
            onClick={() => setInputMode('keypad')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all min-h-[38px] ${
              inputMode === 'keypad'
                ? 'bg-[#00C896] text-[#090B0F] shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            {isFi ? 'Näppäimistö' : 'Keypad'}
          </button>
          <button
            type="button"
            onClick={() => setInputMode('board')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all min-h-[38px] ${
              inputMode === 'board'
                ? 'bg-[#00C896] text-[#090B0F] shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            {isFi ? 'Tikkataulu' : 'Dartboard'}
          </button>
        </div>

        {/* Quick Common Hotkeys */}
        <div className="hidden w-full flex-wrap items-center gap-1.5 lg:flex">
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(20, 3)}
            className="min-h-[38px] px-3 text-xs font-black rounded-xl bg-red-950/40 text-red-300 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all"
            title="Triple 20 (60p)"
          >
            T20
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(19, 3)}
            className="min-h-[38px] px-3 text-xs font-black rounded-xl bg-red-950/40 text-red-300 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all"
            title="Triple 19 (57p)"
          >
            T19
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(25, 2)}
            className="min-h-[38px] px-3 text-xs font-black rounded-xl bg-red-500/20 text-red-200 border border-red-500/40 hover:bg-red-500/30 active:scale-95 transition-all"
            title="Bullseye (50p)"
          >
            BULL
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(20, 2)}
            className="min-h-[38px] px-3 text-xs font-black rounded-xl bg-[#00C896]/20 text-[#00C896] border border-[#00C896]/40 hover:bg-[#00C896]/30 active:scale-95 transition-all"
            title="Double 20 (40p)"
          >
            D20
          </button>
        </div>
      </div>

      {inputMode === 'board' ? (
        <div className="bg-[#111622] border border-[#1C263A] rounded-2xl p-4 flex flex-col items-center justify-center shadow-xl">
          <p className="text-xs text-zinc-400 mb-2 font-medium">
            {isFi ? 'Napauta sektoria taulusta heittääksesi:' : 'Tap sector on the board to throw:'}
          </p>
          <div className="w-full max-w-[min(340px,42dvh)] aspect-square">
            <DartboardSVG
              interactive={!disabled}
              onThrow={(sector, mult) => handleThrow(sector, mult)}
              size="100%"
            />
          </div>
          <div className="mt-3 flex items-center justify-center gap-4 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Tripla / Bull
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Tupla / 25
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-600 inline-block" /> Single
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-[#111622] border border-[#1C263A] rounded-2xl p-2 flex flex-col gap-1.5">
          {/* Multiplier Selector (Single, Double, Triple) */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(1)}
              className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-black tracking-wide transition-all ${
                multiplier === 1
                  ? 'bg-zinc-200 text-[#090B0F] ring-2 ring-white shadow-md'
                  : 'bg-[#182030] text-zinc-300 hover:bg-[#1E273A] active:scale-98'
              }`}
            >
              SINGLE (1x)
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(2)}
              className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-black tracking-wide transition-all ${
                multiplier === 2
                  ? 'bg-[#00C896] text-[#090B0F] ring-2 ring-[#00C896] shadow-md shadow-[#00C896]/20'
                  : 'bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30 hover:bg-[#00C896]/25 active:scale-98'
              }`}
            >
              {isFi ? 'TUPLA (2x)' : 'DOUBLE (2x)'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(3)}
              className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-black tracking-wide transition-all ${
                multiplier === 3
                  ? 'bg-red-500 text-white ring-2 ring-red-400 shadow-md shadow-red-500/20'
                  : 'bg-red-950/40 text-red-300 border border-red-500/30 hover:bg-red-900/40 active:scale-98'
              }`}
            >
              {isFi ? 'TRIPLA (3x)' : 'TRIPLE (3x)'}
            </button>
          </div>

          {/* Special Buttons Row: Miss, 25, Bullseye */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(0, 0)}
              className="min-h-[44px] rounded-xl text-xs sm:text-sm font-black tracking-wide bg-[#182030] text-zinc-400 hover:bg-[#202B40] hover:text-zinc-200 border border-[#222E44] active:scale-95 transition-all"
            >
              {isFi ? 'HUTI (0)' : 'MISS (0)'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(25, 1)}
              className="min-h-[44px] rounded-xl text-xs sm:text-sm font-black tracking-wide bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30 hover:bg-[#00C896]/25 active:scale-95 transition-all"
            >
              25 (Outer)
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(25, 2)}
              className="min-h-[44px] rounded-xl text-xs sm:text-sm font-black tracking-wide bg-red-950/40 text-red-200 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all"
            >
              BULL (50)
            </button>
          </div>

          {/* Number Pad Grid: 1 - 20 (5 columns x 4 rows) */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => {
              const displayScore = num * multiplier;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleKeypadNumber(num)}
                  className={`min-h-[42px] lg:min-h-[48px] relative flex flex-col items-center justify-center rounded-xl font-bold transition-all active:scale-95 ${
                    multiplier === 3
                      ? 'bg-[#182030] text-red-300 hover:bg-red-950/50 hover:border-red-500/60 border border-red-500/30'
                      : multiplier === 2
                      ? 'bg-[#182030] text-[#00C896] hover:bg-[#00C896]/20 hover:border-[#00C896]/60 border border-[#00C896]/30'
                      : 'bg-[#182030] text-zinc-100 hover:bg-[#202B40] border border-[#222E44]'
                  }`}
                >
                  <span className="text-base sm:text-lg leading-tight font-black font-mono">
                    {num}
                  </span>
                  {multiplier > 1 && (
                    <span className="text-[10px] opacity-80 font-mono font-semibold">
                      ={displayScore}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
